import numpy as np, sys, json
# J486b: tách nền #FF00FF ảnh Gemini Cán cân Chakra → client/res/ranked/cc_*.png. Chạy: work/venv/bin/python3 tools/ranked/cancan_assets.py client/res/ranked
from PIL import Image
SRC='/home/minhnq03/Pictures/ranked_gemini/can_can/'; OUT=sys.argv[1]
def key(path):
    a=np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r,g,b=a[...,0],a[...,1],a[...,2]
    m=np.minimum(r,b)-g                      # độ "hồng tím" (nền #FF00FF ⇒ 255)
    al=1-np.clip((m-70)/(200-70),0,1)        # >200 trong suốt, <70 đặc
    # bỏ màu hồng loang ở viền: C = (C - (1-α)·M)/α
    M=np.array([255,0,255],np.float32); A=np.maximum(al,1e-3)[...,None]
    c=np.clip((a-(1-A)*M)/A,0,255)
    out=np.dstack([c,al*255]).astype(np.uint8)
    return Image.fromarray(out,'RGBA')
def bbox(im):
    al=np.asarray(im)[...,3]; ys,xs=np.where(al>8); return im.crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
# 1. khung
k=bbox(key(SRC+'can_can_khung.png')); W=1000; k=k.resize((W,round(k.height*W/k.width)),Image.LANCZOS)
al=np.asarray(k)[...,3]; H=k.height; cyy=H//2
row=al[cyy]; mid=W//2; x0=mid
while x0>0 and row[x0-1]<40: x0-=1
x1=mid
while x1<W-1 and row[x1+1]<40: x1+=1
col=al[:,W//4]; y0=cyy
while y0>0 and col[y0-1]<40: y0-=1
y1=cyy
while y1<H-1 and col[y1+1]<40: y1+=1
k.save(OUT+'/cc_frame.png')
hole=dict(x0=x0,x1=x1,y0=y0,y1=y1,W=W,H=H)
hw,hh=x1-x0+1,y1-y0+1
# 2. luồng: lấy dải giữa cùng tỉ lệ lỗ ruột
for name,dst,dokey in [('can_can_do.png','cc_red.png',1),('can_can_xanh.png','cc_blue.png',0)]:
    im=key(SRC+name) if dokey else Image.open(SRC+name).convert('RGBA')
    bh=round(im.width*hh/hw); top=(im.height-bh)//2
    im.crop((0,top,im.width,top+bh)).resize((hw,hh),Image.LANCZOS).save(OUT+'/'+dst)
# 3. thẻ
t=bbox(key(SRC+'can_can_the.png')); TH=64; t=t.resize((round(t.width*TH/t.height),TH),Image.LANCZOS); t.save(OUT+'/cc_chip.png')
print(json.dumps(dict(hole=hole,frame=[W,H],fill=[hw,hh],chip=[t.width,t.height])))
