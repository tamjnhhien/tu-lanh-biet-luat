// Trích đúng luật và sự thật Prolog từ hai file .pl thật trong core/ để hiển thị khi người dùng bấm vào mệnh đề.
import duLieuSource from "../../core/du-lieu.pl";
import luatSource from "../../core/luat.pl";

const duLieuLines = duLieuSource.split("\n");
const luatLines = luatSource.split("\n");

// Tách từng khối luật (kèm dòng chú thích tiếng Việt ngay trên nó) từ file .pl theo vị trí dòng thật.
function parseClauses(lines) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith(":-") || trimmed.startsWith("% ===")) {
      i++;
      continue;
    }
    const startIdx = i;
    while (i < lines.length && lines[i].trim().startsWith("%")) {
      i++;
    }
    if (i >= lines.length || !lines[i].trim() || lines[i].trim().startsWith(":-")) {
      i++;
      continue;
    }
    const headIdx = i;
    while (i < lines.length && !lines[i].trim().endsWith(".")) {
      i++;
    }
    const endIdx = Math.min(i, lines.length - 1);
    const text = lines.slice(startIdx, endIdx + 1).join("\n");
    const headLine = lines[headIdx].trim();
    blocks.push({
      startLine: startIdx + 1,
      endLine: endIdx + 1,
      headLine,
      text,
    });
    i = endIdx + 1;
  }
  return blocks;
}

const luatBlocks = parseClauses(luatLines);

function findLuat(predicate) {
  return luatBlocks.filter((b) => b.headLine.startsWith(predicate));
}

function findLuatContaining(pattern) {
  return luatBlocks.filter((b) => b.text.includes(pattern));
}

function findFactLine(prefix) {
  for (let i = 0; i < duLieuLines.length; i++) {
    if (duLieuLines[i].startsWith(prefix)) {
      return {
        file: "core/du-lieu.pl",
        lines: `dòng ${i + 1}`,
        code: duLieuLines[i],
      };
    }
  }
  return null;
}

function formatBlock(block) {
  const range = block.startLine === block.endLine
    ? `dòng ${block.startLine}`
    : `dòng ${block.startLine}–${block.endLine}`;
  return {
    file: "core/luat.pl",
    lines: range,
    code: block.text,
  };
}

/**
 * Trả về các đoạn nguồn Prolog thật (từ core/luat.pl và core/du-lieu.pl) ứng với một mệnh đề trong cây Proof.
 * @param {Array<string|number>} goal Ví dụ ["thay", "hanh_la", "hanh_tay"]
 * @param {string} dishId Mã món đang xem, ví dụ "com_chien"
 */
export function lookupPrologRule(goal, dishId, childGoals = []) {
  const [name, ...args] = goal;
  const snippets = [];

  if (name === "nau_duoc") {
    const b = findLuatContaining("proof(nau_duoc(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "con_thieu") {
    const b = findLuatContaining("proof(con_thieu(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "loai") {
    const b = findLuatContaining("proof(loai(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "du") {
    const b = findLuatContaining("proof(du(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "thay") {
    const b = findLuatContaining("proof(thay(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "thieu") {
    const hasSubstitute = childGoals.some((g) => g[0] === "luat_thay");
    const allThieu = findLuatContaining("proof(thieu(");
    const chosen = hasSubstitute
      ? allThieu.find((x) => x.text.includes("luat_thay("))
      : allThieu.find((x) => !x.text.includes("luat_thay("));
    if (chosen) snippets.push(formatBlock(chosen));
  } else if (name === "chan") {
    const b = findLuatContaining("proof(chan(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "can") {
    const fact = findFactLine(`can(${dishId}, ${args[0]}, `) ||
      findFactLine(`luat_thay(${dishId}, `) &&
        duLieuLines
          .map((line, idx) => ({ line, idx }))
          .filter((x) => x.line.startsWith(`luat_thay(${dishId},`) && x.line.includes(`, ${args[0]},`))
          .map((x) => ({ file: "core/du-lieu.pl", lines: `dòng ${x.idx + 1}`, code: x.line }))[0];
    if (fact) snippets.push(fact);
    const b = findLuatContaining("Can is LuongMotNguoi * SoNguoi")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "con_tot") {
    const b = findLuat("con_tot(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "da_hong") {
    const b = findLuat("da_hong(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "khong_du") {
    const b = findLuatContaining("proof(khong_du(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "khong_tranh") {
    const b = findLuat("khong_tranh(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "tranh") {
    const nhomFact = findFactLine(`nhom(${args[0]}, ${args[1]}).`);
    if (nhomFact) snippets.push(nhomFact);
    const b = findLuat("bi_tranh(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "luat_thay") {
    const fact = findFactLine(`luat_thay(${args[0]}, ${args[1]}, ${args[2]}, `);
    if (fact) snippets.push(fact);
    const b = findLuatContaining("proof(thay(")[0];
    if (b) snippets.push(formatBlock(b));
  } else if (name === "khong_co_luat_thay") {
    const b = findLuatContaining("khong_co_luat_thay(")[0];
    if (b) snippets.push(formatBlock(b));
  }

  return snippets;
}
