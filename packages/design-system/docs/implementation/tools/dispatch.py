import json, hashlib, subprocess, sys, os
repo='/Users/andy/dev/keel'
impl=f'{repo}/packages/design-system/docs/implementation'
kit=f'{repo}/docs/component-kit'
def sha(p): return hashlib.sha256(open(p,'rb').read()).hexdigest()
fam=sys.argv[1]
pm=json.load(open(f'{impl}/path-map.json'))
st=json.load(open(f'{impl}/status.json'))
m={f['id']:f for f in json.load(open(f'{kit}/component-manifest.json'))['families']}
base=subprocess.check_output(['git','-C',repo,'rev-parse','HEAD'],text=True).strip()
wt=f'{repo}/.worktrees/{fam}'
if not os.path.exists(wt):
    subprocess.check_call(['git','-C',repo,'worktree','add','-q',wt,'-b',f'comp/{fam}',base])
p=pm['families'][fam]
deps=st['families'][fam]['dependencies']
allowed=[p['behaviour'],p['element'],p['spec'],p['doc'],p['contract'],p['report']]
owner_of={v:k for k,v in pm['sharedCapabilityOwners'].items()}
if fam in owner_of: allowed.append(owner_of[fam])
legacy={'menu':['packages/design-system/src/react/menu.tsx'],'popover':['packages/design-system/src/react/popover.tsx'],'tooltip':['packages/design-system/src/react/tooltip.tsx','packages/design-system/src/react/instant.tsx'],'tabs':['packages/design-system/src/react/tabs.tsx'],'tree':['packages/design-system/src/react/tree.tsx'],'combobox':['packages/design-system/src/react/combobox.tsx'],'modal':['packages/design-system/src/react/dialog.tsx','packages/design-system/src/react/confirm-dialog.tsx'],'toast':['packages/design-system/src/react/toast.tsx']}
allowed+=legacy.get(fam,[])
reqs=[r['id'] for r in json.load(open(f'{impl}/requirements.json'))['requirements'] if r['familyId']==fam]
assignment={'schemaVersion':1,'familyId':fam,'attemptId':f'{fam}-1','baseCommit':base,'worktree':wt,'branch':f'comp/{fam}',
 'contract':{'path':p['contract'],'sha256':None,'state':'drafting'},
 'conventions':{'path':'packages/design-system/docs/implementation/conventions.md','sha256':sha(f'{impl}/conventions.md')},
 'sharedRules':{'path':'docs/component-kit/contracts/shared-rules.md','sha256':sha(f'{kit}/contracts/shared-rules.md')},
 'browserContract':{'path':'docs/component-kit/contracts/browser-tests.md','sha256':sha(f'{kit}/contracts/browser-tests.md')},
 'brief':{'path':f'docs/component-kit/{m[fam]["contract"]}','sha256':sha(f'{kit}/{m[fam]["contract"]}')},
 'sourceCommit':'aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2',
 'sourceSlice':f'packages/design-system/docs/implementation/slices/{fam}.json',
 'tag':p['tag'],'dependencies':deps,'capabilities':m[fam]['capabilities'],'ownedParts':m[fam]['ownedParts'],'requirementIds':reqs,
 'allowedPaths':allowed,
 'forbiddenSharedPaths':['package.json','package-lock.json','packages/design-system/package.json','packages/design-system/src/internal/','packages/design-system/src/elements/base.ts','packages/design-system/tests/browser/support/','packages/design-system/vite.browser.config.ts','packages/design-system/playwright.config.js','packages/design-system/biome.json','packages/design-system/src/index.ts','packages/design-system/docs/implementation/ (except your contract and report)'],
 'browserTestFile':p['spec'],'testPort':p['testPort'],'requiredProjects':['chromium','firefox','webkit'],'reportPath':p['report']}
json.dump(assignment,open(f'{impl}/assignments/{fam}.json','w'),indent=2)
os.makedirs(f'{wt}/packages/design-system/docs/implementation/slices',exist_ok=True)
subprocess.check_call(['node',f'{kit}/tools/api-slice.mjs',fam,'--out',f'{wt}/packages/design-system/docs/implementation/slices/{fam}.json'],stdout=subprocess.DEVNULL)
json.dump(assignment,open(f'{wt}/packages/design-system/docs/implementation/assignments-{fam}.json','w'),indent=2)
print(json.dumps({'worktree':wt,'base':base,'port':p['testPort'],'deps':deps,'reqs':len(reqs)}))
