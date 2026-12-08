// Génère la constante GEO (contours France + voisins, projetés) collée dans index.html.
// Usage : npm i world-atlas@2 topojson-client@3 && node tools/build-geo.cjs  -> geo.js
// Projection : x=(lon-lon0)*k*c, y=(lat1-lat)*k, viewBox 1015 x 1000.
const topo=require('world-atlas/countries-50m.json');
const {feature}=require('topojson-client');
const fc=feature(topo,topo.objects.countries);
const KEEP=['France','Spain','Portugal','Italy','Switzerland','Germany','Belgium','Luxembourg','Netherlands','Austria','United Kingdom','Andorra','Slovenia','Croatia','Czechia','Ireland','Denmark','Morocco','Algeria','Tunisia','Hungary','Slovakia','Poland','Bosnia and Herz.','San Marino','Liechtenstein','Monaco'];
const LON0=-10.5,LAT1=55.5,K=50,C=Math.cos(46.5*Math.PI/180);
const P=([lon,lat])=>[Math.round((lon-LON0)*K*C),Math.round((LAT1-lat)*K)];
const out={};
for(const f of fc.features){const n=f.properties.name;if(!KEEP.includes(n))continue;
 const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;let d='';
 for(const poly of polys)for(const ring of poly){
   let pts=ring.map(P);
   // skip rings fully outside view
   if(pts.every(([x,y])=>x<-60||x>1080||y<-60||y>1060))continue;
   const s=[];for(const p of pts){const l=s[s.length-1];if(!l||Math.hypot(p[0]-l[0],p[1]-l[1])>=2)s.push(p)}
   if(s.length<4)continue;
   d+='M'+s.map(p=>p.join(' ')).join('L')+'Z';}
 if(d)out[n==='France'?'fr':'o_'+n]=d;}
const others=Object.entries(out).filter(([k])=>k!=='fr').map(([,d])=>d).join('');
const js=`const GEO={W:${Math.round(29.5*K*C)},H:1000,lon0:${LON0},lat1:${LAT1},k:${K},c:${C.toFixed(6)},fr:${JSON.stringify(out.fr)},other:${JSON.stringify(others)}};`;
require('fs').writeFileSync('geo.js',js);console.log(js.length,Object.keys(out).length, Math.round(29.5*K*C));
