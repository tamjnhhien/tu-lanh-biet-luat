import pl from "tau-prolog/modules/core.js";
import lists from "tau-prolog/modules/lists.js";
import duLieu from "./du-lieu.pl";
import luat from "./luat.pl";

lists(pl);

const STEP_LIMIT = 200000;

function consultProgram(session, program) {
  return new Promise((resolve, reject) => {
    session.consult(program, {
      text: true,
      script: false,
      html: false,
      url: false,
      file: false,
      success: resolve,
      error: (err) => reject(new Error(`Prolog consult error: ${err}`)),
    });
  });
}

function queryOnce(session, goal) {
  return new Promise((resolve, reject) => {
    session.query(goal, {
      success: () => {
        session.answer({
          success: (ans) => resolve({ status: "success", answer: ans }),
          fail: () => resolve({ status: "fail" }),
          error: (err) => reject(new Error(`Prolog runtime error: ${err}`)),
          limit: () => reject(new Error("Prolog step limit exceeded")),
        });
      },
      error: (err) => reject(new Error(`Prolog query error: ${err}`)),
    });
  });
}

function termToJs(term) {
  if (!term) return null;
  if (pl.type.is_number(term)) return term.value;
  if (pl.type.is_atom(term)) return term.id;
  if (pl.type.is_term(term)) {
    if (term.id === "[]" && term.args.length === 0) return [];
    if (term.id === "." && term.args.length === 2) {
      const out = [];
      let cur = term;
      while (pl.type.is_term(cur) && cur.id === "." && cur.args.length === 2) {
        out.push(termToJs(cur.args[0]));
        cur = cur.args[1];
      }
      return out;
    }
    return { functor: term.id, args: term.args.map(termToJs) };
  }
  return String(term);
}

export async function createKitchen() {
  const session = pl.create(STEP_LIMIT);
  await consultProgram(session, `${duLieu}\n${luat}\n`);
  const res = await queryOnce(session, "danh_muc_nguyen_lieu(Ds).");
  const rawItems = res.status === "success" ? termToJs(res.answer.lookup("Ds")) : [];
  const items = rawItems.map((x) => ({ id: x.args[0], name: x.args[1], unit: x.args[2] }));
  return {
    catalog() {
      return { items, groups: [], dishes: [] };
    },
    async suggest() {
      return { ok: false, error: "BAD_INPUT" };
    },
    async explain() {
      return { ok: false, error: "BAD_INPUT" };
    },
  };
}
