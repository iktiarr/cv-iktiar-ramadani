# CV Iktiar Ramadani

Source LaTeX CV yang otomatis menyinkronkan bagian **Proyek & Portofolio** (`proyek.tex`) dari **Hygraph CMS** dan meng-compile menjadi `CV_Iktiar_Ramadani.pdf` melalui **GitHub Actions**.

## Cara Kerja
1. Setiap kali data `Post` di Hygraph dipublish/diperbarui, webhook di `iktiarramadani.my.id` (atau jadwal harian / manual `workflow_dispatch`) memicu workflow `Sync Hygraph & Build CV PDF`.
2. `scripts/sync-hygraph-projects.mjs` mengambil daftar proyek terbaru dari `HYGRAPH_API` dan menulis ulang `proyek.tex` tanpa mengubah bagian CV lainnya (`header.tex`, `profil.tex`, `pendidikan.tex`, `organisasi.tex`, `pengalaman.tex`, `keahlian.tex`).
3. `xu-cheng/latex-action@v3` meng-compile `main.tex` menjadi `CV_Iktiar_Ramadani.pdf`.
4. Website `iktiarramadani.my.id` mengakses PDF terbaru melalui endpoint `/api/cv`.
