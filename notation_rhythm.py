"""Exact duration spelling and deterministic segmentation for MusicXML."""
from fractions import Fraction
from math import lcm

BASES=[(Fraction(4),'whole'),(Fraction(2),'half'),(Fraction(1),'quarter'),
       (Fraction(1,2),'eighth'),(Fraction(1,4),'16th'),(Fraction(1,8),'32nd'),
       (Fraction(1,16),'64th'),(Fraction(1,32),'128th')]
TUPLETS=(3,5,7)
def rational(value):
    if isinstance(value,float):
        exact=Fraction(str(value))
        candidate=exact.limit_denominator(1008)
        return candidate if abs(float(candidate)-value)<0.000001 else exact
    return Fraction(str(value))
def choices():
    result={}
    for size,name in BASES:
        for dots,factor in [(0,Fraction(1)),(1,Fraction(3,2)),(2,Fraction(7,4))]:
            duration=size*factor
            result.setdefault(duration,{'type':name,'dots':dots,'tuplet':None})
            for actual in TUPLETS:
                # tuplets occupying a space of the closest power-of-two note count
                normal=2 if actual==3 else 4
                duration=size*factor*Fraction(normal,actual)
                result.setdefault(duration,{'type':name,'dots':dots,'tuplet':(actual,normal)})
    return result
SPELLINGS=choices()
def spell(duration):
    return SPELLINGS.get(rational(duration))
def split(duration):
    target=rational(duration)
    if target<=0:raise ValueError('音符時值必須大於零')
    if target in SPELLINGS:return [(target,SPELLINGS[target])]
    # Prefer short deterministic greedy decomposition, not approximation.
    # Binary subdivisions must not be rewritten as exotic tuplets merely
    # because a single tuplet note is numerically longer than a quarter.
    # Keep tuplets available when the target actually requires them.
    binary=target.denominator & (target.denominator-1)==0
    options=sorted((v for v in SPELLINGS if not binary or SPELLINGS[v]['tuplet'] is None),reverse=True)
    pieces=[]
    remainder=target
    for _ in range(64):
        if remainder==0:return [(x,SPELLINGS[x]) for x in pieces]
        candidate=next((v for v in options if v<=remainder),None)
        if candidate is None:break
        pieces.append(candidate)
        remainder-=candidate
    raise ValueError(f'時值 {target} 無法在 64 個記譜事件內精確表示')
def required_divisions(values,minimum=1,limit=100800):
    div=max(1,int(minimum))
    for value in values:
        div=lcm(div,rational(value).denominator)
        if div>limit:raise ValueError('所需 divisions 太大，請先量化音符時間')
    return div
def assign_voices(records):
    """Assign one voice to simultaneous, equal-duration chord tones.

    Different durations at the same onset remain independent voices.
    Return a mapping from every note ID to its voice index.
    """
    clusters={}
    for note_id,start,duration,metadata in records:
        key=(rational(start),rational(duration))
        clusters.setdefault(key,[]).append(note_id)
    ends=[]
    assignment={}
    for (start,duration),ids in sorted(clusters.items(),key=lambda x:(x[0][0],-x[0][1],min(x[1]))):
        end=start+duration
        slot=next((i for i,v in enumerate(ends) if v<=start),None)
        if slot is None:
            slot=len(ends)
            ends.append(end)
        else:
            ends[slot]=end
        for note_id in ids:
            assignment[note_id]=slot
    return assignment,len(ends)
