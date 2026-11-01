// Danh sách đen của nhân vật (chat theo kênh nằm ở chat_store.js).
// Trước đây: Chat / LsvChatSend / SendLatern used to answer "ok" without storing the
// message (the chat list never grew) and AddBlack / RemoveFromBlack changed nothing at all — the
// silent-failure class in tools/dsh/LESSONS.md. tools/delta_audit.js snapshots chats.length / blacks.
const S = require("./state");

const blacks = () => S.miscGet("blacks", () => []);

module.exports = { get blacks() { return blacks(); } };
