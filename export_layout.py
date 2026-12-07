"""Record deterministic system positions from the user's original row selections.

For historical exports, reconstruct the same 1654x2339 layout and accept it
only when every rendered page is pixel-identical to the existing HOMR input.
This avoids trying to rediscover staff boundaries with OpenCV.
"""
import json
from pathlib import Path
from PIL import Image
import numpy as np


def compose_selected_rows(project):
    state = json.loads((project/'selections.json').read_text('utf8'))
    bands = []
    for item in state['files']:
        choices = state['selections'].get(item['file'], [])
        if not choices:
            continue
        with Image.open(project/'images'/item['file']) as original:
            img = original.convert('RGB')
            w,h = img.size
            for top,bottom in choices:
                bands.append(img.crop((round(w*.035),round(top*h),round(w*.975),round(bottom*h))))
    if not bands:
        return [], []
    W,H,M,G=1654,2339,85,50
    pages=[]
    mapping=[]
    canvas=Image.new('RGB',(W,H),'white')
    y=M
    pnum=1
    for ordinal,row in enumerate(bands,1):
        factor=min(1.,(W-2*M)/row.width,(H-2*M)/row.height)
        nw=max(1,round(row.width*factor))
        nh=max(1,round(row.height*factor))
        if y+nh>H-M:
            pages.append(canvas)
            canvas=Image.new('RGB',(W,H),'white')
            y=M
            pnum+=1
        resized=row.resize((nw,nh),Image.Resampling.LANCZOS) if factor!=1 else row
        x=(W-nw)//2
        canvas.paste(resized,(x,y))
        mapping.append({'page':pnum,'system':sum(a['page']==pnum for a in mapping)+1,
                        'ordinal':ordinal,'box':[x,y,x+nw,y+nh]})
        y+=nh+G
    pages.append(canvas)
    return pages,mapping


def verified_export_systems(project):
    try:
        pages,rows=compose_selected_rows(project)
        existing=sorted((project/'output').glob('score_*.png'))
        if not pages or len(pages)!=len(existing):
            return []
        for rendered,saved in zip(pages,existing):
            with Image.open(saved) as image:
                if image.size!=rendered.size or not np.array_equal(
                    np.asarray(image.convert('RGB')), np.asarray(rendered)):
                    return []
        return rows
    except (OSError,ValueError,KeyError,TypeError):
        return []
