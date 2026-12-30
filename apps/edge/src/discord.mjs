// Discord signatures cover the exact raw body, not re-serialized JSON.
const encoder = new TextEncoder();
const hex = (value, size) => {
  if (typeof value !== "string" || value.length !== size * 2 || !/^[0-9a-f]+$/i.test(value)) return null;
  return Uint8Array.from(value.match(/../g), byte => Number.parseInt(byte, 16));
};

export async function verifyDiscordRequest(request, body, publicKey, now = Date.now()) {
  const signature = hex(request.headers.get("X-Signature-Ed25519"), 64);
  const timestamp = request.headers.get("X-Signature-Timestamp");
  const keyBytes = hex(publicKey, 32);
  // Bound the replay window; state-changing actions also deduplicate interaction IDs.
  if (!signature || !keyBytes || !/^\d{10}$/.test(timestamp ?? "") ||
      Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  try {
    const key = await crypto.subtle.importKey("raw", keyBytes, "Ed25519", false, ["verify"]);
    const prefix = encoder.encode(timestamp);
    const message = new Uint8Array(prefix.length + body.length);
    message.set(prefix);
    message.set(body, prefix.length);
    return await crypto.subtle.verify("Ed25519", key, signature, message);
  } catch {
    return false;
  }
}

export const snowflake = value => typeof value === "string" && /^\d{17,20}$/.test(value);
export const json = (data, status = 200) => Response.json(data, { status });
export const message = content => ({
  content: String(content).slice(0, 1900), allowed_mentions: { parse: [] }
});
export const reply = content => json({ type: 4, data: { ...message(content), flags: 64 } });
export const defer = () => json({ type: 5, data: { flags: 64 } });

const api = "https://discord.com/api/v10";
export async function editOriginal(interaction, content, request = fetch) {
  const response = await request(`${api}/webhooks/${interaction.application_id}/${encodeURIComponent(interaction.token)}/messages/@original`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(typeof content === "string" ? message(content) : content), signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) {
    // Never log the webhook URL, interaction token, or arbitrary response body.
    const error=new Error("Interaction reply failed");
    error.status=response.status;
    throw error;
  }
}

export async function sendReminder(userId, token, request = fetch, content = "TARS Edge: your scheduled learning reminder is due!") {
  if (!snowflake(userId) || !token) throw new Error("Reminder configuration unavailable");
  const headers = { Authorization: `Bot ${token}`, "Content-Type": "application/json" };
  const channel = await request(`${api}/users/@me/channels`, {
    method: "POST", headers, body: JSON.stringify({ recipient_id: userId }), signal: AbortSignal.timeout(5000)
  });
  if (!channel.ok) throw new Error("Could not open reminder DM");
  const data = await channel.json();
  if (!snowflake(data.id)) throw new Error("Invalid Discord channel");
  const result = await request(`${api}/channels/${data.id}/messages`, {
    method: "POST", headers, body: JSON.stringify({content:"",embeds:[{title:"🔔 TARS · Learning reminder",description:String(content).slice(0,1900),color:0x14B8A6,footer:{text:"Open your test server to continue learning."}}],allowed_mentions:{parse:[]}}),
    signal: AbortSignal.timeout(5000)
  });
  if (!result.ok) throw new Error("Reminder send failed");
}
