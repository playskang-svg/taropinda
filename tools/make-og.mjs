import sharp from 'sharp';
const W=1200,H=630, d='public/proto/decks/night-gold/';
const bg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" cx="30%" cy="0%" r="120%"><stop offset="0" stop-color="#2a2358"/><stop offset=".45" stop-color="#151a3d"/><stop offset="1" stop-color="#0b1026"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>
${Array.from({length:40},(_,i)=>`<circle cx="${(i*263)%W}" cy="${(i*149)%H}" r="${1+(i%3)}" fill="#e6c47a" opacity="${.25+(i%4)*.12}"/>`).join('')}
<text x="70" y="170" font-family="Malgun Gothic" font-weight="700" font-size="30" fill="#e6c47a">무료 타로 · taro.pinda.kr</text>
<text x="70" y="262" font-family="Malgun Gothic" font-weight="700" font-size="76" fill="#f3efe4">고민을 떠올리며</text>
<text x="70" y="352" font-family="Malgun Gothic" font-weight="700" font-size="76" fill="#f3efe4">카드를 골라 보세요</text>
<text x="70" y="430" font-family="Malgun Gothic" font-size="30" fill="#c9c3b6">연애 · 재회 · 궁합 · 재물 · 이직 · 시험</text>
<rect x="70" y="474" width="250" height="64" rx="32" fill="#e6c47a"/><text x="195" y="517" text-anchor="middle" font-family="Malgun Gothic" font-weight="700" font-size="30" fill="#1b1530">타로핀다</text></svg>`;
const card=async(f,w,rot)=>{const b=await sharp(d+f).resize(w).png().toBuffer();return sharp(b).rotate(rot,{background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();};
const c1=await card('m06-lovers.webp',190,-10), c2=await card('m17-star.webp',210,0), c3=await card('m19-sun.webp',190,10);
await sharp(Buffer.from(bg)).composite([{input:c1,left:735,top:150},{input:c3,left:975,top:150},{input:c2,left:850,top:110}]).jpeg({quality:85}).toFile('public/og.jpg');
console.log('ok');