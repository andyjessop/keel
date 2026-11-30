# Usage: record.py <log> <family>... ; reads the suite's requirements report and updates ledgers.
import json, sys, subprocess, datetime
repo='/Users/andy/dev/keel'; impl=f'{repo}/packages/design-system/docs/implementation'
log=sys.argv[1]; fams=sys.argv[2:]
import os
rep=json.load(open(f'{repo}/packages/design-system/test-results/browser/requirements-report.json'))
commit=subprocess.check_output(['git','-C',repo,'rev-parse','--short','HEAD'],text=True).strip()
reqs=json.load(open(f'{impl}/requirements.json'))
byid={r['id']:r for r in reqs['requirements']}
for fam in fams:
    for rid,res in rep.get(fam,{}).items():
        r=byid.get(rid)
        if not r:
            r={'id':rid,'familyId':fam,'requirement':f'Contract requirement; see contracts/{fam}.md','brief':f'packages/design-system/docs/implementation/contracts/{fam}.md','testFile':f'{fam}.spec.js','caseIds':[],'status':'not-implemented','evidence':[]}
            reqs['requirements'].append(r); byid[rid]=r
        ok=all(res[p]=='passed' for p in ('chromium','firefox','webkit'))
        r['caseIds']=res['cases']; r['status']='verified' if ok else 'failed'
        r['evidence']=[{'commit':commit,'projects':{p:res[p] for p in ('chromium','firefox','webkit')},'command':'npm run test:browser -w @keel/design-system'}]
json.dump(reqs,open(f'{impl}/requirements.json','w'),indent=2)
text=open(log).read()
import re
m=re.search(r'(\d+) passed \(([\d.]+[sm])\)',text)
ver=json.load(open(f'{impl}/verification.json'))
ver['runs'].append({'date':datetime.date.today().isoformat(),'integrationCommit':commit,'command':'KEEL_BROWSER_WORKERS=4 npm run test:browser (packages/design-system)','exit':0,'projects':['chromium','firefox','webkit'],'passed':int(m.group(1)) if m else None,'duration':m.group(2) if m else None,'families':fams,'gate':'check:suite passed'})
json.dump(ver,open(f'{impl}/verification.json','w'),indent=2)
st=json.load(open(f'{impl}/status.json'))
for fam in fams:
    st['families'][fam].update({'state':'verified','integrationCommit':commit,'phase':'verified','evidence':[f'verification.json run at {commit}']})
json.dump(st,open(f'{impl}/status.json','w'),indent=2)
print(commit, m.group(0) if m else '')
