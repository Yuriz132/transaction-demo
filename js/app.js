"use strict";

const DEFAULTS = Object.freeze({
  direction: "income",
  amount: "3000.00",
  balance: "3604.00",
  cardNumber: "6222****4202",
  account: "1705****0707",
  accountName: "卓亚菲",
  summary: "工资",
  transactionTime: "2026-08-15T09:20:47",
  venue: "河北祥涵建筑工程有限公司",
  category: "工资福利",
  included: false,
  note: ""
});

const RECEIPT_WIDTH = 530;
const RECEIPT_HEIGHT = 1080;
const fieldIds = Object.keys(DEFAULTS);
const state = { ...DEFAULTS };
const elements = {};
let toastTimer;

function getElements() {
  fieldIds.forEach((id) => {
    elements[id] = document.getElementById(id);
  });
  [
    "editorForm", "resetButton", "exportButton", "previewStage", "receiptViewport", "receipt",
    "previewAmount", "previewBalance", "previewCardNumber", "previewAccount", "previewAccountName",
    "previewTime", "previewSummary", "previewVenue", "previewDetailAmount", "previewCategory",
    "previewSwitch", "previewNote", "previewNoteCount", "noteCount", "toast",
    "transactionDate", "transactionClock"
  ].forEach((id) => { elements[id] = document.getElementById(id); });
}

function formatMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0.00";
  return Math.min(Math.abs(number), 999999999).toFixed(2);
}

function parseDateTime(value) {
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/);
  if (!match) return { date: "", clock: "00:00:00" };
  return { date: match[1], clock: `${match[2]}:${match[3] || "00"}` };
}

function joinDateTime(date, clock) {
  if (!date) return "";
  const time = clock.length === 5 ? `${clock}:00` : (clock || "00:00:00");
  return `${date}T${time}`;
}

function formatTime(value) {
  if (!value) return "未设置时间";
  const { date, clock } = parseDateTime(value);
  return date ? `${date} ${clock}` : "未设置时间";
}

function setText(id, value) {
  elements[id].textContent = value;
}

function render() {
  const sign = state.direction === "income" ? "+" : "−";
  setText("previewAmount", `${sign}${formatMoney(state.amount)}`);
  elements.previewAmount.classList.toggle("expense", state.direction === "expense");
  elements.previewAmount.classList.toggle("income", state.direction === "income");
  setText("previewBalance", formatMoney(state.balance));
  setText("previewCardNumber", state.cardNumber || "未填写");
  setText("previewAccount", state.account || "未填写");
  setText("previewAccountName", state.accountName || "未填写");
  setText("previewTime", formatTime(state.transactionTime));
  setText("previewSummary", state.summary || "未填写");
  setText("previewVenue", state.venue || "未填写");
  setText("previewDetailAmount", formatMoney(state.amount));
  setText("previewCategory", state.category || "未分类");
  setText("previewNote", state.note || "点击写备注");
  elements.previewNote.classList.toggle("has-note", Boolean(state.note));
  const countText = `${state.note.length}/50`;
  setText("previewNoteCount", countText);
  setText("noteCount", countText);
  elements.previewSwitch.classList.toggle("on", !state.included);
}

function readField(event) {
  const target = event.target;
  if (target.id === "transactionDate" || target.id === "transactionClock") {
    state.transactionTime = joinDateTime(elements.transactionDate.value, elements.transactionClock.value);
    render();
    return;
  }
  if (!target.name || !(target.name in state)) return;
  state[target.name] = target.type === "checkbox" ? target.checked : target.value;
  render();
}

function syncForm() {
  fieldIds.forEach((id) => {
    if (id === "transactionTime") return;
    const field = elements[id];
    if (field.type === "checkbox") field.checked = state[id];
    else field.value = state[id];
  });
  const parsed = parseDateTime(state.transactionTime);
  elements.transactionDate.value = parsed.date;
  elements.transactionClock.value = parsed.clock;
  render();
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("show");
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 2800);
}

function fitReceipt() {
  const availableWidth = Math.max(280, elements.previewStage.clientWidth - 32);
  const scale = Math.min(1, availableWidth / RECEIPT_WIDTH);
  elements.receiptViewport.style.width = `${RECEIPT_WIDTH * scale}px`;
  elements.receiptViewport.style.height = `${RECEIPT_HEIGHT * scale}px`;
  elements.receipt.style.transform = `scale(${scale})`;
}

function canvasContext() {
  const canvas = document.createElement("canvas");
  canvas.width = RECEIPT_WIDTH * 2;
  canvas.height = RECEIPT_HEIGHT * 2;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas 导出");
  context.scale(2, 2);
  context.textBaseline = "alphabetic";
  return { canvas, context };
}

function useFont(context, size, weight = 400, family = "sans") {
  const fontFamily = family === "arial"
    ? "Arial, sans-serif"
    : '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  context.font = `${weight} ${size}px ${fontFamily}`;
}

function drawText(context, text, x, y, options = {}) {
  context.save();
  useFont(context, options.size || 21, options.weight || 400, options.family || "sans");
  context.fillStyle = options.color || "#333333";
  context.textAlign = options.align || "left";
  context.fillText(String(text), x, y, options.maxWidth);
  context.restore();
}

function drawCenteredLines(context, lines, centerX, startY, lineHeight, options = {}) {
  lines.forEach((line, index) => {
    drawText(context, line, centerX, startY + index * lineHeight, { ...options, align: "center" });
  });
}

function wrapLines(context, text, maxWidth, maxLines = 2) {
  const characters = Array.from(String(text));
  const lines = [];
  let current = "";
  characters.forEach((character) => {
    const candidate = current + character;
    if (context.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = character;
    } else {
      current = candidate;
    }
  });
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines;
  const visible = lines.slice(0, maxLines);
  let last = `${visible[maxLines - 1]}…`;
  while (context.measureText(last).width > maxWidth && last.length > 1) {
    last = `${last.slice(0, -2)}…`;
  }
  visible[maxLines - 1] = last;
  return visible;
}

function drawLine(context, x1, y1, x2, y2, color = "#eeeeee", width = 1) {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.restore();
}

function drawReceipt(context) {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT);

  // 顶部导航
  drawLine(context, 0, 79.5, 530, 79.5, "#f0f0f0");
  context.save();
  context.strokeStyle = "#777777";
  context.lineWidth = 2;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(36, 25); context.lineTo(25, 40); context.lineTo(36, 55); context.stroke();
  context.beginPath();
  context.arc(407, 32, 10, Math.PI * 1.15, Math.PI * 1.85);
  context.stroke();
  context.beginPath();
  context.arc(407, 48, 10, Math.PI * 0.15, Math.PI * 0.85);
  context.stroke();
  context.beginPath();
  context.moveTo(396, 38); context.lineTo(396, 44);
  context.moveTo(418, 38); context.lineTo(418, 44);
  context.stroke();
  context.beginPath();
  context.moveTo(474, 24); context.lineTo(474, 46);
  context.moveTo(466, 38); context.lineTo(474, 46); context.lineTo(482, 38);
  context.moveTo(461, 48); context.lineTo(461, 58); context.lineTo(489, 58); context.lineTo(489, 48); context.stroke();
  context.restore();
  drawText(context, "收支详情", 265, 50, { size: 28, weight: 500, align: "center" });

  // 金额区
  const sign = state.direction === "income" ? "+" : "−";
  drawText(context, `${sign}${formatMoney(state.amount)}`, 265, 142, {
    size: 50, weight: 700, family: "arial", align: "center",
    color: state.direction === "income" ? "#c8514d" : "#444444"
  });
  drawText(context, `余额： ${formatMoney(state.balance)}`, 265, 182, { size: 21, weight: 600, align: "center", color: "#888888" });

  // 交易信息
  const rows = [
    ["交易卡号", state.cardNumber || "未填写"],
    ["交易账户", state.account || "未填写"],
    ["交易户名", state.accountName || "未填写"],
    ["交易时间", formatTime(state.transactionTime)],
    ["业务摘要", state.summary || "未填写"],
    ["交易场所", state.venue || "未填写"],
    ["交易金额", formatMoney(state.amount)]
  ];
  rows.forEach(([label, value], index) => {
    const baseline = 227 + index * 47;
    const color = index === 4 ? "#5d8793" : "#333333";
    drawText(context, label, 14, baseline, { color: "#777777" });
    drawText(context, value, 516, baseline, { align: "right", color, maxWidth: 370 });
  });

  drawText(context, "查看全部", 250, 573, { size: 22, align: "center", color: "#888888" });
  context.fillStyle = "#aaaaaa";
  context.beginPath(); context.moveTo(294, 563); context.lineTo(304, 563); context.lineTo(299, 570); context.closePath(); context.fill();
  context.fillStyle = "#f4f4f4";
  context.fillRect(0, 600, 530, 12);

  // 详情设置
  drawText(context, "详情设置", 21, 658, { size: 25, weight: 500 });

  drawText(context, "分类", 21, 744, { size: 22, color: "#888888" });
  const categoryText = state.category || "未分类";
  drawText(context, categoryText, 466, 744, { size: 22, align: "right", color: "#444444", maxWidth: 180 });
  drawText(context, "›", 500, 746, { size: 32, family: "arial", align: "center", color: "#c6c6c6" });
  drawLine(context, 21, 767, 509, 767);

  drawText(context, "不计入收支", 21, 829, { size: 22, color: "#888888" });
  context.save();
  const switchOn = !state.included;
  const switchX = switchOn ? 465 : 441;
  context.fillStyle = switchOn ? "#f6e4e3" : "#fafafa";
  context.strokeStyle = switchOn ? "#dbaaa7" : "#e5e5e5";
  context.beginPath(); context.roundRect(441, 788, 68, 42, 22); context.fill(); context.stroke();
  context.shadowColor = "rgba(0,0,0,0.16)"; context.shadowBlur = 6; context.shadowOffsetY = 2;
  context.fillStyle = "#ffffff";
  context.beginPath(); context.arc(switchX + 19, 809, 17, 0, Math.PI * 2); context.fill();
  context.restore();
  drawLine(context, 21, 852, 509, 852);

  drawText(context, "备注", 21, 899, { size: 20, color: "#888888" });
  drawText(context, `${state.note.length}/50`, 68, 899, { size: 13, color: "#aaaaaa" });
  const note = state.note || "点击写备注";
  context.save();
  useFont(context, 20);
  const noteLines = wrapLines(context, note, 330, 2);
  context.restore();
  noteLines.forEach((line, index) => drawText(context, line, 21, 938 + index * 27, { size: 20, color: state.note ? "#777777" : "#aaaaaa" }));
  context.save();
  context.strokeStyle = "#e2e2e2"; context.setLineDash([4, 3]); context.strokeRect(437, 916, 66, 66);
  context.setLineDash([]); context.strokeStyle = "#999999"; context.lineWidth = 3;
  context.strokeRect(449, 936, 42, 28);
  context.beginPath(); context.moveTo(457, 936); context.lineTo(461, 929); context.lineTo(475, 929); context.lineTo(479, 936); context.stroke();
  context.beginPath(); context.arc(470, 950, 8, 0, Math.PI * 2); context.stroke();
  context.restore();
}

function safeFileTime(value) {
  return (value || "演示数据").replace(/[T:]/g, "-");
}

async function exportPng() {
  const button = elements.exportButton;
  const buttonLabel = button.querySelector("span");
  button.disabled = true;
  buttonLabel.textContent = "正在导出";
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const { canvas, context } = canvasContext();
    drawReceipt(context);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("图片生成失败")), "image/png");
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `收支详情_UI演示_${safeFileTime(state.transactionTime)}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("PNG 已导出");
  } catch (error) {
    console.error(error);
    showToast(`导出失败：${error.message}`, true);
  } finally {
    button.disabled = false;
    buttonLabel.textContent = "导出 PNG";
  }
}

function initialize() {
  getElements();
  syncForm();
  elements.editorForm.addEventListener("submit", (event) => event.preventDefault());
  elements.editorForm.addEventListener("input", readField);
  elements.editorForm.addEventListener("change", readField);
  elements.resetButton.addEventListener("click", () => {
    Object.assign(state, DEFAULTS);
    syncForm();
    showToast("已恢复虚构演示数据");
  });
  elements.exportButton.addEventListener("click", exportPng);
  window.addEventListener("resize", fitReceipt, { passive: true });
  fitReceipt();
}

document.addEventListener("DOMContentLoaded", initialize);
