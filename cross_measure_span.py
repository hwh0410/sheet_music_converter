"""Plan a note's bar-by-bar sounding segments before MusicXML engraving."""
from notation_rhythm import rational

def plan_span(measures, measure_index, start, duration):
    if not isinstance(measure_index,int) or measure_index<1 or measure_index>len(measures):
        raise ValueError('小節索引不正確')
    start=rational(start)
    remain=rational(duration)
    if start<0 or remain<=0:
        raise ValueError('音符起點或時值不正確')
    result=[]
    pos=start
    for i in range(measure_index-1,len(measures)):
        length=measures[i].get('expected_beats')
        if length is None or length<=0:
            raise ValueError('跨小節路徑上缺少正確拍號')
        bar=rational(length)
        if pos>=bar:
            raise ValueError('音符起點超出所選小節')
        chunk=min(remain,bar-pos)
        if chunk>0:
            result.append({'measure_index':i+1,'start':float(pos),
                           'duration':float(chunk),'tie_stop':bool(result),
                           'tie_start':remain>chunk})
            remain-=chunk
        if remain==0:
            return result
        pos=rational(0)
    raise ValueError('音符持續時間超出樂曲最後一小節')
