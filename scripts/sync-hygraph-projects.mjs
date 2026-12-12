import fs from "node:fs";
import path from "node:path";

const endpoint = (process.env.HYGRAPH_API || "").trim();
const token = (process.env.HYGRAPH_API_TOKEN || "").trim();

if (!endpoint) {
  console.log("HYGRAPH_API not set; keeping existing proyek.tex and sertifikasi.tex.");
  process.exit(0);
}

const EXCLUDED_JENIS = new Set(["BLOG", "ARTIKEL"]);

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
  return String(raw)
    .trim()
    .replace(/%/g, "\\%")
    .replace(/#/g, "\\#")
    .replace(/&/g, "\\&");
}

function formatDisplayHost(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./i, "");
  } catch {
    return rawUrl;
  }
}

function buildSummary(post) {
  const seo = (post.seoDescription || "").trim();
  const rawText = (post.deskripsi?.text || "").replace(/\\n|\r?\n/g, " ").replace(/\s+/g, " ").trim();
  const chosen = seo.length >= 40 ? seo : rawText || seo || "Karya portofolio digital.";
  if (chosen.length <= 360) return chosen;
  const cut = chosen.slice(0, 357);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 200 ? cut.slice(0, lastSpace) : cut) + "...";
}

const QUERY = `
  query GetCvHygraphData {
    posts(stage: PUBLISHED, first: 100, orderBy: tanggal_DESC, locales: [id]) {
      id
      judul
      seoDescription
      link
      jenis
      tanggal
      deskripsi {
        text
      }
    }
    sertifikats(stage: PUBLISHED, first: 100, orderBy: createdAt_DESC) {
      id
      nama
      file {
        url
      }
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

  if (!res.ok) {
    throw new Error(`Hygraph HTTP ${res.status}: ${await res.text()}`);
  }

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
    const lines = ["\\section{Proyek \\& Portofolio}", ""];
    for (const post of projects) {
      const title = escapeLatex(post.judul);
      const summary = escapeLatex(buildSummary(post));
      const link = (post.link || "").trim();

      lines.push(`\\resumeSimpleEntry{${title}}{}`);
      lines.push("\\begin{itemize}");
      lines.push(`    \\item ${summary}`);
      if (link && /^https?:\/\//i.test(link)) {
        const safeHref = escapeHrefUrl(link);
        const displayHost = escapeLatex(formatDisplayHost(link));
        lines.push(`    \\item \\textbf{Tautan Proyek:} \\href{${safeHref}}{${displayHost}}`);
      }
      lines.push("\\end{itemize}");
      lines.push("");
    }
    fs.writeFileSync(path.resolve(process.cwd(), "proyek.tex"), lines.join("\n"), "utf8");
    console.log(`Updated proyek.tex with ${projects.length} projects.`);
  }

  const allCerts = Array.isArray(json?.data?.sertifikats) ? json.data.sertifikats : [];
  const certs = allCerts.filter((c) => c?.nama && c?.file?.[0]?.url);
  if (certs.length > 0) {
    const certLines = ["\\section{Sertifikasi \\& Lisensi}", "", "\\begin{itemize}[leftmargin=0.15in, itemsep=3pt]"];
    for (const c of certs) {
      const name = escapeLatex(c.nama);
      const safeUrl = escapeHrefUrl(c.file[0].url);
      certLines.push(`    \\item \\textbf{${name}} — \\href{${safeUrl}}{Lihat Sertifikat}`);
    }
    certLines.push("\\end{itemize}", "");
    fs.writeFileSync(path.resolve(process.cwd(), "sertifikasi.tex"), certLines.join("\n"), "utf8");
    console.log(`Updated sertifikasi.tex with ${certs.length} certificates.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
