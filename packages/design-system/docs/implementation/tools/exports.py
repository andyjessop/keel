import json,sys,os
p='/Users/andy/dev/keel/packages/design-system/package.json'
pkg=json.load(open(p))
for fam in sys.argv[1:]:
    beh='dialog' if fam=='modal' else fam
    for kind,path in (('behaviours',f'./src/behaviours/{beh}/index.ts'),('elements',f'./src/elements/{beh}.ts')):
        if not os.path.exists('/Users/andy/dev/keel/packages/design-system/'+path[2:]): continue
        pkg['exports'][f'./{kind}/{beh}']={'types':path,'@workspace/source':path,'default':path}
json.dump(pkg,open(p,'w'),indent=2); open(p,'a').write('\n')
