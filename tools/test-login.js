/* tools/test-login.js — §SIGN-IN: people are always told what happened to their sign-in.
   Run: node tools/test-login.js */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const core = read('js/core.js'), acct = read('js/auth-account.js'), list = read('js/listings.js'), nav = read('js/ui-nav.js'), glass = read('js/liquid-glass.js'), html = read('index.html'), css = read('style.css');
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n); };
const fn = (src, name) => { const i = src.indexOf('function ' + name + '('); let d = 0, j = src.indexOf('{', i); do { d += src[j] === '{' ? 1 : src[j] === '}' ? -1 : 0; j++; } while (d); return src.slice(i, j); };

console.log('\n§SIGN-IN — coming back from Google or an email link');
const grab = core.slice(core.indexOf('var _authReturn = ') + 'var _authReturn = '.length, core.indexOf('let _db = null;')).trim().replace(/;$/, '');
const back = (hash, search) => new Function('window', 'URLSearchParams', 'return ' + grab)({ location: { hash: hash || '', search: search || '' } }, URLSearchParams);
ok(back('', '') === null && back('', '?ad=a1&ref=KERR') === null && back('#access_token=x&token_type=bearer', '') === null, 'an ordinary visit or a good sign-in is not an error');
ok(back('#error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code').text === 'Unable to exchange external code', 'the reason is read from the # part');
ok(back('', '?error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user').text === 'Database error saving new user', 'and from the ? part');
ok(back('#access_token=x&type=recovery').recovery === true, 'a password-reset link is recognised');
ok(core.indexOf('var _authReturn') < core.indexOf('supabase.createClient(CFG'), 'read before the sign-in library starts (it wipes the address)');
const msg = new Function(fn(acct, 'authReturnMsg') + 'return authReturnMsg;')();
ok(/expired/.test(msg({ code: 'otp_expired', text: 'Email link is invalid or has expired' })), 'an old email link says it has expired');
ok(/cancelled/.test(msg({ code: 'access_denied', text: 'The user denied your request' })), 'cancelling at Google says so');
ok(/\(Unable to exchange external code\)$/.test(msg({ code: 'unexpected_failure', text: 'Unable to exchange external code' })), 'anything else keeps the reason, so a screenshot says what to fix');
ok(/renderNav\(\);\s*if \(typeof authReturn === 'function'\) authReturn\(\);/.test(nav), 'init() says it as soon as we know who is signed in');

console.log('\n§SIGN-IN — signed in means signed in');
const rs = fn(list, 'restoreSession');
ok(/CU = null; L\.sess = null; _signInEnded = true;/.test(rs), 'a remembered name without a real sign-in is signed out, and told');
ok(/!\(error && !\(error\.status >= 400 && error\.status < 500\)\)/.test(rs), 'but a missing connection never signs anyone out');
ok(/function hookNav/.test(glass) && /safe\(syncMe\)/.test(glass) && /safe\(hookNav\)/.test(glass), 'the home header changes the moment someone signs in or out');

console.log('\n§SIGN-IN — messages point at things that are on the screen');
const friendly = new Function('EMAIL_SIGNUP_ENABLED', fn(core, 'friendlyAuthError') + 'return friendlyAuthError;');
ok(/Continue with Google/.test(friendly(false)({ message: 'Invalid login credentials' })) && !/sign-in link/.test(friendly(false)({ message: 'Invalid login credentials' })), 'wrong password: Google, not the hidden email link, while email sign-up is off');
ok(/sign-in link/.test(friendly(true)({ message: 'Invalid login credentials' })), 'and the email link once email sign-up is back on');
const gb = html.indexOf('onclick="signInWithGoogle()"', html.indexOf('id="ovAuth"'));
ok(gb > 0 && gb < html.indexOf('id="fLogin"') && html.indexOf('id="authOr"') < html.indexOf('id="fLogin"'), 'Google comes first: most members joined with it and have no password');
ok(/classList\.add\('try-google'\)/.test(fn(acct, 'doLogin')) && /#ovAuth\.try-google/.test(read('v3-glass.css')) && /classList\.remove\('new-pass', 'try-google'\)/.test(fn(acct, 'openAuth')), 'a wrong password points at the Google button, until the window is opened again');
const sp = fn(acct, 'saveProfile');
ok(/_db\.auth\.updateUser\(\{ password \}\)/.test(sp) && /sbUpdateUser\(CU\.id, \{ name, phone, parish \}\)/.test(sp) && !/updates\.password/.test(sp), 'Edit profile sets a password through the sign-in system, never in the profile');
ok(/await _db\.from\('ads'\)\.update\(\{ seller_name/.test(sp), 'a new name really reaches your ads (the request used to be built but never sent)');
ok(/id="fNewPass"/.test(html) && /updateUser\(\{ password: v \}\)/.test(acct) && /#ovAuth\.new-pass #fNewPass \{ display: block; \}/.test(css), '"Forgot password?" ends with a place to set the new one');
ok(/if \(!_db\) return authErr\(/.test(fn(core, 'signInWithGoogle')), 'the Google button says so if sign-in could not load');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
