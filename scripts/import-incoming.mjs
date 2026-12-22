import fs from "node:fs";
import assert from "node:assert/strict";
const files = fs.readdirSync("incoming");
const catalog = JSON.parse(fs.readFileSync("content/catalog.json", "utf8"));
const pick = (re) => {
  const hits = files.filter((f) => re.test(f));
  assert.equal(hits.length, 1, re.source);
  return "incoming/" + hits[0];
};
const css =
  ".interactive,.quiz,td,select{background:var(--surface,white);color:var(--text,#153446)}aside,th,.formula,.quiz label:hover,.quiz button[type=reset]{background:var(--sidebar,#edf3f7);color:inherit}main,article{padding:0;margin:0}output{color:var(--success,#155a53)}.quiz .good,.quiz .bad{color:#153446}.controls>*{min-width:0}table{min-width:0}footer{padding:12px 0}.quiz{margin:0}body{--ink:var(--text,#153446);--blue:var(--accent,#14758e)}";
for (let n = 1; n <= 2; n++) {
  const { id, titles } = catalog[n - 1];
  const dir = "content/lessons/" + id;
  const meta = JSON.parse(fs.readFileSync(dir + "/metadata.json", "utf8"));
  const materials = meta.materials;
  for (const l of ["ru"]) {
    const source = pick(
      new RegExp("^Yachting_Lesson_0" + n + "_.*_RU[.]html$"),
    );
    const doc = fs.readFileSync(source, "utf8");
    assert(
      !/fetch\(|XMLHttpRequest|localStorage|eval\(|<script src|sendBeacon|document\.cookie|window\.open/i.test(
        doc,
      ),
    );
    const head =
      doc
        .split("</style>")[0]
        .replace(/<title>.*?<\/title>/, "<title>" + titles[l] + "</title>") +
      css +
      "</style></head><body><main>";
    const footer = doc
      .match(/<footer>.*?<\/footer>/s)[0]
      .replace(/<a [^>]+>(.*?)<\/a>/g, "$1");
    const provenance = (
      doc.match(/<aside class="provenance">.*?<\/aside>/)?.[0] || ""
    ).replace(/ Ссылки на видео.*?</, "<");
    const article = doc
      .split('<article id="lesson-' + n + '">')[1]
      .split("</article>")[0];
    const quiz = article.match(/<form .*?<\/form>/s)[0];
    let theory = article
      .replace(quiz, "")
      .replace(/^<div class="meta">.*?<\/p>/, "")
      .replace(/<aside>Следующий урок:.*?<\/aside>/, "");
    if (l === "ru")
      theory = theory
        .replace(/<table>.*?<\/table>/g, (table) => {
          if (!table.includes("English")) return table;
          const cols = table.includes("<th>Назначение</th>") ? 2 : 1;
          return table.replace(
            /<tr>(.*?)<\/tr>/g,
            (_, row) =>
              "<tr>" +
              row
                .match(/<t[dh]>.*?<\/t[dh]>/g)
                .slice(0, cols)
                .join("") +
              "</tr>",
          );
        })
        .replace(/ \([a-zA-Z][^()]*\)/g, "")
        .replace(/ — (mainsail|jib) — (Großsegel|Fock)/g, "")
        .replace(/ \/ (Tack \/ Wende|Gybe \/ Halse|preventer)/g, "");
    const script = doc.split("<script>")[1].split("</script>")[0];
    const [drawing, quizCode] = script.split("for(const form of $$('.quiz'))");
    assert(quizCode);
    const testId = id + "-quiz",
      testVersion = materials.ru.test.testVersion;
    const questions = (html) => html.match(/<fieldset[\s\S]*?<\/fieldset>/g);
    assert.deepEqual(
      questions(quiz),
      questions(fs.readFileSync(dir + "/tests/ru.html", "utf8")),
      "Changed quiz requires new testVersion",
    );
    const evaluate = quizCode
      .replace(
        "form.addEventListener('submit',",
        `const check=$('button[type=button]',form);
form.addEventListener('submit',e=>e.preventDefault());
check.addEventListener('click',`,
      )
      .replace(
        "let score=0",
        `if(check.disabled)return;check.disabled=true;let score=0`,
      )
      .replace(
        "form.addEventListener('reset',()=>{",
        "form.addEventListener('reset',()=>{check.disabled=false;",
      )
      .replace(
        /\}\);\s*form\.addEventListener\('reset'/,
        `window.LearnSail?.result({testId:'${testId}',testVersion:'${testVersion}',language:'${l}',correct:score,total:all.length,attemptId:crypto.randomUUID()});});form.addEventListener('reset'`,
      );
    assert(evaluate.includes("LearnSail"));
    const end = "</script></body></html>";
    fs.writeFileSync(
      dir + "/" + l + ".html",
      head +
        theory +
        "</main>" +
        provenance +
        footer +
        "<script>" +
        drawing +
        end,
    );
    fs.writeFileSync(
      dir + "/tests/" + l + ".html",
      head +
        quiz.replace('type="submit"', 'type="button"') +
        "</main><script>" +
        drawing.split("const rad=")[0] +
        "for(const form of $$('.quiz'))" +
        evaluate +
        end,
    );
    const file = (path) => ({ status: "published", version: "1.1.0", path });
    materials[l] = {
      theory: file(l + ".html"),
      test: { ...file("tests/" + l + ".html"), testId, testVersion },
      video: { ...materials.ru.video, status: "draft" },
    };
    console.log(id, l, (quiz.match(/<fieldset/g) || []).length);
  }
  fs.writeFileSync(
    dir + "/metadata.json",
    JSON.stringify(
      {
        ...meta,
        version: "1.1.0",
        materials,
      },
      null,
      2,
    ),
  );
}
