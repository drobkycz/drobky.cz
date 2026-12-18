const token = process.env.INSTAGRAM_ACCESS_TOKEN.trim();
console.log('Token format:', token.startsWith('IG') ? 'Instagram' : token.startsWith('EAA') ? 'Facebook' : 'unknown', /[\s"']/.test(token) ? 'contains whitespace or quotes' : '');
for (const path of ['me?fields=id','me/media?fields=id&limit=1']) {
  const r = await fetch('https://graph.instagram.com/'+path+'&access_token='+encodeURIComponent(token));
  const {error} = await r.json();
  const reason = ['expired','Cannot parse','invalidated','Invalid OAuth','permission','session','malformed'].find(s=>error?.message?.toLowerCase().includes(s.toLowerCase()));
  console.log(path, r.status, error?.code, error?.error_subcode, reason);
}
