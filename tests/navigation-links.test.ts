import test from 'node:test';
import assert from 'node:assert/strict';
import { isAppleDevice, navigationLinks, parseMapPoint } from '../src/lib/navigation-links';

test('all navigator links preserve the chosen branch coordinates with no private query context',()=>{
  const point={latitude:24.713551234567,longitude:46.675295123456};
  const input={...point,VIN:'private-vin',phone:'private-phone',orderId:'private-order'};
  const links=navigationLinks(input);
  const google=new URL(links.google),apple=new URL(links.apple),waze=new URL(links.waze),browser=new URL(links.browser);
  const coordinate=`${point.latitude},${point.longitude}`;
  assert.equal(google.origin,'https://www.google.com');assert.equal(google.searchParams.get('api'),'1');assert.equal(google.searchParams.get('destination'),coordinate);
  assert.equal(apple.origin,'https://maps.apple.com');assert.equal(apple.pathname,'/directions');assert.equal(apple.searchParams.get('destination'),coordinate);
  assert.equal(waze.origin,'https://www.waze.com');assert.equal(waze.searchParams.get('ll'),coordinate);assert.equal(waze.searchParams.get('navigate'),'yes');
  assert.equal(browser.origin,'https://www.openstreetmap.org');assert.equal(browser.searchParams.get('mlat'),String(point.latitude));assert.equal(browser.searchParams.get('mlon'),String(point.longitude));
  for(const value of Object.values(links)){assert.ok(value.startsWith('https://'));assert.ok(!/private|VIN|phone|orderId|origin=|source=/.test(value));}
  assert.notEqual(navigationLinks({latitude:21.4858,longitude:39.1925}).google,links.google);
});
test('navigation never turns a missing or malformed destination into a zero point',()=>{
  for(const point of [{latitude:0,longitude:0},{latitude:NaN,longitude:40},{latitude:91,longitude:40},{latitude:24,longitude:181},{latitude:24,longitude:Infinity}])assert.throws(()=>navigationLinks(point),/INVALID_COORDINATES/);
  assert.equal(parseMapPoint('0','0'),null);assert.equal(parseMapPoint('٠','٠'),null);assert.equal(parseMapPoint('',''),null);assert.equal(parseMapPoint('24',''),null);assert.equal(parseMapPoint('','46'),null);
  assert.equal(parseMapPoint('0x18','46'),null);assert.equal(parseMapPoint('24foo','46'),null);assert.equal(parseMapPoint('91','46'),null);assert.equal(parseMapPoint('24','-181'),null);
});
test('manual coordinate entry accepts Arabic and Persian digits without losing decimals',()=>{
  assert.deepEqual(parseMapPoint('٢٤٫٧١٣٥٥١','٤٦٫٦٧٥٢٩٥'),{latitude:24.713551,longitude:46.675295});
  assert.deepEqual(parseMapPoint('۲۴.۷۱','۴۶.۶۷'),{latitude:24.71,longitude:46.67});
  assert.deepEqual(parseMapPoint('-24,71','-46,67'),{latitude:-24.71,longitude:-46.67});
});
test('Apple option describes device family without claiming any installed application',()=>{
  assert.equal(isAppleDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X)','iPhone'),true);
  assert.equal(isAppleDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)','MacIntel'),true);
  assert.equal(isAppleDevice('Mozilla/5.0 (Linux; Android 14)','Linux armv8l'),false);
  assert.equal(isAppleDevice('Mozilla/5.0 (Windows NT 10.0)','Win32'),false);
});
