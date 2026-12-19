// Junta as manchetes dos sites oficiais e separa por família de segmento.
// Roda todo dia no GitHub (sem IA, sem custo) e grava manchetes.json.
import { writeFileSync } from "node:fs";

const FEEDS = [
  { fonte: "Agência Brasil", url: "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml" },
  { fonte: "Agência Sebrae", url: "https://agenciasebrae.com.br/feed/", todos: true },
  { fonte: "Receita Federal", url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/RSS", todos: true },
];

// Palavras que ligam a manchete a cada família (sem acento, minúsculas).
const FAMILIAS = {
  todos: ["simples", "mei", "microempreendedor", "imposto", "tributar", "receita federal", "imposto de renda", "pequenos negocios", "pequenas empresas", "empreendedor", "credito", "juros", "pix", "nota fiscal", "cnpj", "salario minimo", "selic"],
  comercio: ["varejo", "comercio", "loja", "vendas", "e-commerce", "consumidor", "natal", "black friday", "shopping", "importa"],
  beleza_saude: ["saude", "beleza", "estetica", "academia", "anvisa", "cosmetic", "bem-estar"],
  alimentacao: ["restaurante", "alimento", "bares", "turismo", "evento", "hotel", "gastronom", "food"],
  servicos: ["servicos", "autonomo", "profissional liberal", "consultoria", "seguro", "marketing"],
  imoveis: ["imovel", "imoveis", "imobiliari", "construcao", "habitac", "aluguel", "financiamento habitacional", "minha casa"],
  digital: ["digital", "internet", "tecnologia", "inteligencia artificial", "educacao", "ensino", "curso", "startup"],
};

// Notícias sobre políticos e partidos ficam de fora: o foco é o negócio do cliente.
const FORA = ["lula", "bolsonaro", "ministro", "ministra", "deputad", "senador", "partido", "eleic", "stf", "congresso"];

const DIAS = 14;
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const clean = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#8217;/g, "'").replace(/\s+/g, " ").trim();
const tag = (block, name) => { const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i")); return m ? clean(m[1]) : ""; };

async function ler(feed) {
  try {
    const xml = await fetch(feed.url, { headers: { "User-Agent": "ezze-noticias/1.0" }, signal: AbortSignal.timeout(20000) }).then((r) => r.text());
    const blocos = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
    return blocos.map((b) => ({
      titulo: tag(b, "title"),
      link: tag(b, "link") || (b.match(/rdf:about="([^"]+)"/) || [])[1] || "",
      data: new Date(tag(b, "pubDate") || tag(b, "dc:date") || tag(b, "date") || 0).toISOString(),
      fonte: feed.fonte,
      todos: !!feed.todos,
    })).filter((i) => i.titulo && i.link.startsWith("https://"));
  } catch (e) {
    console.error(`[manchetes] ${feed.fonte}: ${e.message}`);
    return [];
  }
}

const limite = Date.now() - DIAS * 86400000;
const todas = (await Promise.all(FEEDS.map(ler))).flat()
  .filter((i) => new Date(i.data).getTime() >= limite)
  .sort((a, b) => b.data.localeCompare(a.data));

const saida = { atualizado_em: new Date().toISOString(), familias: {} };
for (const f of Object.keys(FAMILIAS)) saida.familias[f] = [];
const vistos = new Set();
for (const i of todas) {
  if (vistos.has(i.link)) continue;
  vistos.add(i.link);
  const t = norm(i.titulo);
  if (FORA.some((p) => t.includes(p))) continue;
  const fams = Object.entries(FAMILIAS).filter(([, ps]) => ps.some((p) => t.includes(p))).map(([f]) => f);
  if (fams.length === 0 && i.todos) fams.push("todos");
  for (const f of fams) {
    if (saida.familias[f].length < 15) saida.familias[f].push({ titulo: i.titulo, link: i.link, fonte: i.fonte, data: i.data });
  }
}

writeFileSync("manchetes.json", JSON.stringify(saida, null, 2) + "\n");
console.log(`[manchetes] ${todas.length} lidas; por família:`, Object.fromEntries(Object.entries(saida.familias).map(([k, v]) => [k, v.length])));
