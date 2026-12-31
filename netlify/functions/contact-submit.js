// Same-origin relay to the existing Lurie Estates contact handler.
// It never changes the downstream destination or logs submitted personal details.
const upstream = "https://script.google.com/macros/s/AKfycbxJa1fyDHv6t5bV86_Y_pJLsrjV6Cqi0yhWxkXLy0Hl4jAmJGMIMCtEwG9aNkwpDsL2Gg/exec";
const noStore = { "Cache-Control": "no-store", "Content-Type": "text/html; charset=utf-8" };
function problem(status, title, message) {
  return {statusCode:status, headers:noStore, body:"<!DOCTYPE html><html lang='en'><meta name='viewport' content='width=device-width, initial-scale=1'><title>Lurie Estates | Contact</title><link rel='stylesheet' href='/static/style.css'><body style='min-height:100vh;display:grid;place-items:center;padding:1.5rem'><main style='max-width:620px;text-align:center;padding:2rem;border:1px solid #594e31;border-radius:24px;background:#1d2024'><h1 style='color:#f3dd92'>"+title+"</h1><p>"+message+"</p><p><a href='mailto:max@lurieestates.com'>Email our team</a> · <a href='/'>Return to homepage</a></p></main></body></html>"};
}
exports.handler = async (event) => {
  if(event.httpMethod === "GET") return {statusCode:200,headers:{"Content-Type":"application/json","Cache-Control":"no-store"},body:JSON.stringify({status:"ready"})};
  if(event.httpMethod !== "POST") return {statusCode:405,headers:{"Allow":"POST, GET","Cache-Control":"no-store"},body:"Method not allowed"};
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "";
    if(raw.length > 40000) return problem(400,"Message too long","Please shorten your message and try again.");
    const posted = new URLSearchParams(raw);
    const fields = new URLSearchParams({"form-name":"contact"});
    for (const [name,max] of [["name",150],["email",254],["subject",250],["message",10000]]) {
      const value=(posted.get(name)||"").trim();
      if(!value || value.length>max) return problem(400,"Please check your details","One or more required fields are empty or too long. Return to the contact page to review your message.");
      fields.set(name,value);
    }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.get("email"))) return problem(400,"Please check your email address","Enter a valid email address before submitting.");
    const response=await fetch(upstream,{method:"POST",body:fields,redirect:"follow",signal:AbortSignal.timeout(12000)});
    const reply=(await response.text()).trim();
    let accepted=/^success[.!]?$/i.test(reply);
    try {const result=JSON.parse(reply); accepted=accepted || result===true || result==="success" || result?.success===true || result?.status==="success";} catch {}
    if(response.ok && accepted) return {statusCode:303,headers:{"Location":"/success.html","Cache-Control":"no-store"},body:""};
    return problem(502,"We couldn't confirm your message","Your submission may have been received, but we couldn't verify it. Please email our team if you need assistance.");
  } catch {
    return problem(502,"We couldn't confirm your message","Your submission may have been received, but we couldn't verify it. Please email our team if you need assistance.");
  }
};
