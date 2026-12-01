#!/usr/bin/env python3
import json, sys, pathlib, warnings; warnings.filterwarnings("ignore")
from jsonschema import Draft7Validator, RefResolver
H=pathlib.Path(__file__).parent
S={p.stem.replace('.schema',''):json.load(open(p,encoding='utf-8')) for p in (H/'schemas').glob('*.schema.json')}
store={s['$id']:s for s in S.values()}
ok=True
for name,schema in S.items():
    v=Draft7Validator(schema,resolver=RefResolver(schema['$id'],schema,store=store))
    for kind,expect in (('examples',True),('negative',False)):
        p=H/kind/f'{name}.json'
        if not p.exists(): continue
        errs=list(v.iter_errors(json.load(open(p,encoding='utf-8'))))
        passed=(len(errs)==0); flag='OK ' if passed==expect else 'FAIL'
        if passed!=expect: ok=False
        print(f'{flag} {kind:9s} {name:24s} errors={len(errs)}')
sys.exit(0 if ok else 1)
