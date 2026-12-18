import json,glob,os,statistics as st,csv,collections
rows=collections.defaultdict(list)
for f in sorted(glob.glob('results/raw/*.json')):
    site,form,*rest=os.path.basename(f)[:-5].split('_'); page='/'+'/'.join(x for x in rest[:-1] if x)+('/' if any(rest[:-1]) else '')
    try: d=json.load(open(f))
    except Exception: continue
    a=d['audits']; g=lambda k: a[k]['numericValue']
    rows[(form,page,site)].append(dict(score=round(d['categories']['performance']['score']*100),fcp=g('first-contentful-paint'),lcp=g('largest-contentful-paint'),tbt=g('total-blocking-time'),cls=g('cumulative-layout-shift'),si=g('speed-index'),kb=a['total-byte-weight']['numericValue']/1024,req=len(a['network-requests']['details']['items'])))
out=[]
for (form,page,site),v in sorted(rows.items()):
    m=lambda k: st.median(x[k] for x in v)
    out.append([form,page,site,len(v),round(m('score')),round(m('fcp')),round(m('lcp')),round(m('tbt')),round(m('cls'),3),round(m('si')),round(m('kb')),round(m('req'))])
with open('results/summary.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['form','page','site','runs','perf_score','fcp_ms','lcp_ms','tbt_ms','cls','speed_index_ms','transfer_kb','requests']); w.writerows(out)
print(open('results/summary.csv').read())
