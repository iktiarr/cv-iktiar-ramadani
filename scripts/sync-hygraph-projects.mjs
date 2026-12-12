import fs from "node:fs";
import path from "node:path";

const endpoint = (process.env.HYGRAPH_API || "").trim();
const token = (process.env.HYGRAPH_API_TOKEN || "").trim();

if (!endpoint) {
  console.log("HYGRAPH_API not set; keeping existing proyek.tex and sertifikasi.tex.");
  process.exit(0);
}

const EXCLUDED_JENIS = new Set(["BLOG", "ARTIKEL"]);

const UPPERCASE_ACRONYMS = new Set([
  "AI", "IT", "IBM", "SDM", "UI", "UX", "UI/UX", "SQL", "API", "GIS",
  "ERD", "RDBMS", "GDGOC", "UTM", "OSIS", "FPMP", "UKM", "BOT", "TOT",
  "WTM", "FGD", "BIMA", "KND", "II", "III", "IV", "VI", "VII", "VIII",
  "XII", "XIII", "SMA", "ID", "CV", "PDF", "LLM", "GEN", "X",
]);

const LOWERCASE_WORDS = new Set([
  "dan", "di", "ke", "dari", "yang", "untuk", "by", "of", "in", "to", "for", "and", "the", "or", "with",
]);

function formatCertificateTitle(rawName) {
  const cleaned = String(rawName || "").trim();
  if (!cleaned) return "Dokumen Tanpa Nama";
  return cleaned
    .split(/\s+/)
    .map((token, idx) => {
      const match = token.match(/^([^A-Za-z0-9]*)([A-Za-z0-9./-]+)([^A-Za-z0-9]*)$/);
      if (!match) return token;
      const [, prefix, core, suffix] = match;
      const upper = core.toUpperCase();
      if (UPPERCASE_ACRONYMS.has(upper)) {
        return upper === "GDGOC" ? `${prefix}GDGoC${suffix}` : `${prefix}${upper}${suffix}`;
      }
      if (core.includes(".")) {
        const lower = core.toLowerCase();
        return `${prefix}${lower.charAt(0).toUpperCase()}${lower.slice(1)}${suffix}`;
      }
      if (core.includes("-")) {
        const parts = core.split("-").map((part) => {
          const pUpper = part.toUpperCase();
          if (UPPERCASE_ACRONYMS.has(pUpper)) return pUpper;
          const pLower = part.toLowerCase();
          return pLower.charAt(0).toUpperCase() + pLower.slice(1);
        });
        return `${prefix}${parts.join("-")}${suffix}`;
      }
      const lower = core.toLowerCase();
      if (idx > 0 && LOWERCASE_WORDS.has(lower)) return `${prefix}${lower}${suffix}`;
      return `${prefix}${lower.charAt(0).toUpperCase()}${lower.slice(1)}${suffix}`;
    })
    .join(" ");
}

function escapeLatex(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([&%$#_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHrefUrl(raw) {
  if (!raw) return "";
  return String(raw).trim().replace(/%/g, "\\%").replace(/#/g, "\\#").replace(/&/g, "\\&");
}

function formatDisplayHost(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, "");
  } catch {
    return rawUrl;
  }
}

function buildSummary(seoRaw, descRaw, fallback) {
  const seo = String(seoRaw || "").trim();
  const rawText = String(descRaw || "").replace(/\\n|\r?\n/g, " ").replace(/\s+/g, " ").trim();
  const chosen = seo.length >= 40 ? seo : rawText || seo || fallback;
  if (chosen.length <= 360) return chosen;
  const cut = chosen.slice(0, 357);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 200 ? cut.slice(0, lastSpace) : cut) + "...";
}

const QUERY = `
  query GetCvHygraphData {
    posts(stage: PUBLISHED, first: 100, orderBy: tanggal_DESC, locales: [id, en]) {
      id
      judul
      seoDescription
      link
      jenis
      deskripsi { text }
      localizations(includeCurrent: true, locales: [id, en]) {
        locale
        judul
        seoDescription
        deskripsi { text }
      }
    }
    sertifikats(stage: PUBLISHED, first: 100, orderBy: createdAt_DESC) {
      id
      nama
      file { url }
    }
  }
`;

async function main() {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ query: QUERY }),
  });

  if (!res.ok) throw new Error(`Hygraph HTTP ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (Array.isArray(json.errors) && json.errors.length > 0) {
    throw new Error(`Hygraph GraphQL error: ${json.errors.map((e) => e.message).join("; ")}`);
  }

  const allPosts = Array.isArray(json?.data?.posts) ? json.data.posts : [];
  const projects = allPosts.filter((p) => {
    const jenis = String(p?.jenis || "").trim().toUpperCase();
    return Boolean(p?.judul) && !EXCLUDED_JENIS.has(jenis);
  });

  if (projects.length > 0) {
    const renderProjects = (lang) => {
      const heading = lang === "en" ? "Projects \\& Portfolio" : "Proyek \\& Portofolio";
      const linkLabel = lang === "en" ? "Project Link:" : "Tautan Proyek:";
      const fallback = lang === "en" ? "Digital portfolio work." : "Karya portofolio digital.";
      const lines = [`\\section{${heading}}`, ""];
      for (const post of projects) {
        const loc = Array.isArray(post.localizations)
          ? post.localizations.find((l) => l.locale === lang)
          : null;
        const title = escapeLatex(loc?.judul || post.judul);
        const summary = escapeLatex(
          buildSummary(loc?.seoDescription || post.seoDescription, loc?.deskripsi?.text || post.deskripsi?.text, fallback),
        );
        const link = (post.link || "").trim();
        lines.push(`\\resumeSimpleEntry{${title}}{}`);
        lines.push("\\begin{itemize}");
        lines.push(`    \\item ${summary}`);
        if (link && /^https?:\/\//i.test(link)) {
          lines.push(`    \\item \\textbf{${linkLabel}} \\href{${escapeHrefUrl(link)}}{${escapeLatex(formatDisplayHost(link))}}`);
        }
        lines.push("\\end{itemize}");
        lines.push("");
      }
      return lines.join("\n");
    };

    fs.writeFileSync(path.resolve(process.cwd(), "proyek.tex"), renderProjects("id"), "utf8");
    fs.mkdirSync(path.resolve(process.cwd(), "en"), { recursive: true });
    fs.writeFileSync(path.resolve(process.cwd(), "en/proyek.tex"), renderProjects("en"), "utf8");
    console.log(`Updated proyek.tex & en/proyek.tex with ${projects.length} projects.`);
  }

  const allCerts = Array.isArray(json?.data?.sertifikats) ? json.data.sertifikats : [];
  const certs = allCerts.filter((c) => c?.nama && c?.file?.[0]?.url);
  if (certs.length > 0) {
    const renderCerts = (heading) => {
      const certLines = [`\\section{${heading}}`, "", "\\begin{itemize}[leftmargin=0.15in, itemsep=3pt]"];
      for (const c of certs) {
        const name = escapeLatex(formatCertificateTitle(c.nama));
        const safeUrl = escapeHrefUrl(c.file[0].url);
        certLines.push(`    \\item \\href{${safeUrl}}{\\textbf{${name}}}`);
      }
      certLines.push("\\end{itemize}", "");
      return certLines.join("\n");
    };
    fs.writeFileSync(path.resolve(process.cwd(), "sertifikasi.tex"), renderCerts("Sertifikasi \\& Lisensi"), "utf8");
    fs.mkdirSync(path.resolve(process.cwd(), "en"), { recursive: true });
    fs.writeFileSync(path.resolve(process.cwd(), "en/sertifikasi.tex"), renderCerts("Certifications \\& Licenses"), "utf8");
    console.log(`Updated sertifikasi.tex & en/sertifikasi.tex with ${certs.length} certificates.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
