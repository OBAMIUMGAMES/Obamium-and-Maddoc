import json,collections,os,sys
r=sum([json.load(open(f'c{i}.json')) for i in range(3)],[]); by=collections.defaultdict(list)
for q in r: by[tuple(q['at'])].append(q)
inside=[k for k,v in by.items() if sum(q['n']>6500 for q in v)>=3]
print('spots inside something solid (left out):',len(inside),inside)
t=collections.Counter(); best={}
for k,v in by.items():
    if k in inside: continue
    for q in v:
        for m,n in q['c'].items():
            t[m]+=n
            best.setdefault(m,[]).append((n,q['at'],q['a'],q['up']))
for m,n in t.most_common(30): print(m,n,sorted(best[m],key=lambda x:-x[0])[:3])
