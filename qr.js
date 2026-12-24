function qr(text){
 const mul=(a,b)=>{let r=0;for(;b;b>>=1){if(b&1)r^=a;a<<=1;if(a&256)a^=285}return r};
 const by=[...new TextEncoder().encode(text)].slice(0,17);
 let bits='0100'+by.length.toString(2).padStart(8,'0')+by.map(b=>b.toString(2).padStart(8,'0')).join('');
 bits+='0'.repeat(Math.min(4,152-bits.length));bits+='0'.repeat((8-bits.length%8)%8);
 const data=bits.match(/.{8}/g).map(x=>parseInt(x,2));for(let p=236;data.length<19;p^=253)data.push(p);
 let g=[1],a=1;for(let i=0;i<7;i++){const n=[...g,0];g.forEach((v,j)=>n[j+1]^=mul(v,a));g=n;a=mul(a,2)}
 const rem=Array(7).fill(0);data.forEach(d=>{const f=d^rem.shift();rem.push(0);g.slice(1).forEach((v,j)=>rem[j]^=mul(v,f))});
 const all=[...data,...rem].map(b=>b.toString(2).padStart(8,'0')).join('');
 const m=[...Array(21)].map(()=>Array(21)),set=(x,y,v)=>m[y][x]=v?1:0;
 for(let i=0;i<21;i++){set(6,i,i%2==0);set(i,6,i%2==0)}
 [[3,3],[17,3],[3,17]].forEach(([cx,cy])=>{for(let y=-4;y<5;y++)for(let x=-4;x<5;x++){const k=Math.max(Math.abs(x),Math.abs(y)),X=cx+x,Y=cy+y;if(X>=0&&X<21&&Y>=0&&Y<21)set(X,Y,k!=2&&k!=4)}});
 const f=i=>(0x77C4>>i)&1;
 for(let i=0;i<6;i++)set(8,i,f(i));set(8,7,f(6));set(8,8,f(7));set(7,8,f(8));for(let i=9;i<15;i++)set(14-i,8,f(i));
 for(let i=0;i<8;i++)set(20-i,8,f(i));for(let i=8;i<15;i++)set(8,6+i,f(i));set(8,13,1);
 let k=0,up=true;for(let x=20;x>0;x-=2){if(x==6)x=5;for(let i=0;i<21;i++){const y=up?20-i:i;for(const c of[x,x-1])if(m[y][c]===undefined)set(c,y,(+all[k++]||0)^((y+c)%2==0))}up=!up}
 return '<svg viewBox="-4 -4 29 29" shape-rendering="crispEdges"><path d="'+m.map((r,y)=>r.map((v,x)=>v?`M${x} ${y}h1v1h-1z`:'').join('')).join('')+'"/></svg>';
}
