# Vòng tròn 12 tướng key (q17, --profile top, --swap), 8 tiến trình song song.
#   python3 work/tools/balance/round_robin.py [thử.json|-] [n=40]
# thử.json: vá THỬ chồng lên balance_patch.json (cùng định dạng {"skill":{id:{trường:giá trị}},"hq":{hero:{trường:hệ số}}}), xem try_patch.js.
import subprocess,json,sys,itertools,os
from concurrent.futures import ThreadPoolExecutor
S=os.path.dirname(os.path.abspath(__file__)); P=sys.argv[1] if len(sys.argv)>1 else "-"; N=int(sys.argv[2]) if len(sys.argv)>2 else 40
H=[10820,10830,11020,10970,10960,10940,10930,10900,10880,10860,10840,10810]
NM={10820:"SageMinato",10830:"RinSasuke",11020:"Hagoromo",10970:"Kashin",10960:"HokNaruto",10940:"LWSasuke",10930:"Momoshiki",10900:"Kaguya",10880:"SageHashi",10860:"Indra",10840:"Ashura",10810:"6PNaruto"}
def run(p):
  a,b=p; env=dict(os.environ)
  cmd=["node"]+(["-r",S+"/try_patch.js"] if P!="-" else [])+["work/tools/balance/sim.js","--a","%d:17"%a,"--b","%d:17"%b,"--n",str(N),"--swap","--profile","top"]
  if P!="-": env["PATCH"]=P
  o=subprocess.run(cmd,capture_output=True,text=True,env=env,cwd=os.path.join(S,"../../..")).stdout.strip().splitlines()[-1]
  d=json.loads(o); return a,b,d["winA"]+d["draw"]/2
W={h:0 for h in H}; M={}
with ThreadPoolExecutor(8) as ex:
  for a,b,w in ex.map(run,itertools.combinations(H,2)):
    W[a]+=w; W[b]+=N-w; M[(a,b)]=w
for h in sorted(H,key=lambda h:-W[h]): print("%-11s %5.1f%%"%(NM[h],100*W[h]/(N*11)))
for t in (10820,10830):
  print(NM[t],"vs:"," ".join("%s %d"%(NM[o][:6],round(100*(M[(t,o)] if (t,o) in M else N-M[(o,t)])/N)) for o in H if o!=t))
