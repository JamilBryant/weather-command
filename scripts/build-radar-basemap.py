#!/usr/bin/env python3
"""Build simplified regional cartography from public-domain Natural Earth GeoJSON.
Usage: python scripts/build-radar-basemap.py /path/to/natural-earth-geojson public/radar-map
Input stems are defined below, obtained from the Natural Earth vector repository.
"""
import json, math, sys
from pathlib import Path

source=Path(sys.argv[1])
output=Path(sys.argv[2])
output.mkdir(parents=True,exist_ok=True)
extent=(-132,20,-58,54)

def features(name):
    for path in (source/(name+'.geojson'),source/(name+'.json')):
        if path.exists():
            return json.loads(path.read_text())['features']
    raise FileNotFoundError(name)

def project(lon,lat):
    lat=max(-85,min(85,lat))
    return ((lon+180)/360*32768,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)*16384)

def overlaps(coords, box=extent):
    return bool(coords) and max(p[0] for p in coords)>=box[0] and min(p[0] for p in coords)<=box[2] and max(p[1] for p in coords)>=box[1] and min(p[1] for p in coords)<=box[3]

def simplify(pts,tol):
    """Douglas-Peucker with distance to segment, in z=7 pixels."""
    if len(pts)<3:return pts
    a,b=pts[0],pts[-1]
    dx,dy=b[0]-a[0],b[1]-a[1]; den=dx*dx+dy*dy
    def error(p):
        u=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)) if den else 0
        return (p[0]-a[0]-u*dx)**2+(p[1]-a[1]-u*dy)**2
    i=max(range(1,len(pts)-1),key=lambda i:error(pts[i]))
    return simplify(pts[:i+1],tol)[:-1]+simplify(pts[i:],tol) if error(pts[i])>tol*tol else [a,b]

def path(coords,tol,closed=False):
    if not overlaps(coords):return ''
    pts=simplify([project(*c[:2]) for c in coords],tol)
    values=[]
    for pt in pts:
        pt=tuple(round(x) for x in pt)
        if not values or values[-1]!=pt:values.append(pt)
    if len(values)<(4 if closed else 2):return ''
    ax,ay=values[0]
    parts=[f'M{ax} {ay}l']
    for bx,by in values[1:]:
        parts.append(f'{bx-ax} {by-ay}')
        ax,ay=bx,by
    return parts[0]+' '.join(parts[1:])+('z' if closed else '')

def lines(name,tol,keep=lambda p,c:True):
    result=[]
    for feature in features(name):
        geo=feature['geometry']
        if not geo: continue
        cs=geo['coordinates']
        for row in [cs] if geo['type']=='LineString' else cs if geo['type']=='MultiLineString' else []:
            if keep(feature['properties'], row):result.append(path(row,tol))
    return ''.join(result)

def polygons(name,tol):
    result=[]
    for f in features(name):
        g=f['geometry']
        if not g:continue
        p=g['coordinates']
        for poly in [p] if g['type']=='Polygon' else p if g['type']=='MultiPolygon' else []:
            if poly and overlaps(poly[0]):
                result.extend(path(ring,tol,True) for ring in poly)
    return ''.join(result)

def road(p,c):
    zoom=p.get('min_zoom') or 99
    return p['type'] in ('Major Highway','Secondary Highway','Expressway') and (zoom<=7.3 if overlaps(c,(-91,34,-81,43)) else zoom<=6.5)

paths={
 'land':polygons('ne_50m_land',1.1),
 'lakes':polygons('ne_50m_lakes',.85),
 'state':lines('ne_10m_admin_1_states_provinces_lines',.65,lambda p,c:p.get('ADM0_A3') in ('USA','CAN','MEX')),
 'river':lines('ne_10m_rivers_lake_centerlines',.8),
 'road':lines('ne_10m_roads',.95,road),
}
names={}
for f in features('ne_10m_populated_places'):
    if not f['geometry'] or f['geometry']['type']!='Point':continue
    lon,lat=f['geometry']['coordinates'][:2]
    if not overlaps([(lon,lat)]):continue
    p=f['properties']
    n=p.get('NAME') or p.get('NAMEASCII')
    if not n or p.get('SCALERANK',99)>8:continue
    names[n]=[n,*[round(x) for x in project(lon,lat)],p.get('SCALERANK',8)]

# Add regional reference labels not present in Natural Earth's generalized list.
for n,lon,lat,rank in [
 ('Fort Wayne',-85.139,41.079,5),('Lima',-84.106,40.742,7),('Kokomo',-86.134,40.487,7),
 ('Indianapolis',-86.158,39.768,4),('Muncie',-85.386,40.193,7),('Dayton',-84.192,39.759,6),
 ('Bloomington',-86.527,39.165,6),('Cincinnati',-84.512,39.103,4),('Louisville',-85.759,38.253,4),
 ('Lexington',-84.504,38.040,5),('Owensboro',-87.113,37.772,6),('Bowling Green',-86.443,36.968,6),
 ('Clarksville',-87.359,36.53,6),('Nashville',-86.782,36.167,4),('Murfreesboro',-86.390,35.846,7),
 ('Knoxville',-83.920,35.960,5)
]:
    names[n]=[n,*[round(x) for x in project(lon,lat)],rank]
for k,v in paths.items():
    (output/(k+'.json')).write_text(json.dumps(v,separators=(',',':'))+'\n')
(output/'cities.json').write_text(json.dumps(sorted(names.values(),key=lambda r:r[3]),separators=(',',':'),ensure_ascii=False)+'\n')
