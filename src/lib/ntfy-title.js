/** Encode Unicode titles for ntfy's ASCII-compatible HTTP header. */
export function ntfyTitleHeader(title) {
  if (typeof title !== 'string' || /^[\x20-\x7e]*$/.test(title)) return title;

  const encoder = new TextEncoder();
  const words = [];
  let chunk = '';
  for (const character of title) {
    const bytes = String.fromCharCode(...encoder.encode(character));
    // RFC 2047 limits each encoded word (including its wrapper) to 75 chars.
    if (chunk.length + bytes.length > 45) {
      words.push(`=?UTF-8?B?${btoa(chunk)}?=`);
      chunk = '';
    }
    chunk += bytes;
  }
  words.push(`=?UTF-8?B?${btoa(chunk)}?=`);
  return words.join(' ');
}
