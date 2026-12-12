name: Sync Hygraph & Build CV PDF

on:
  push:
    branches:
      - main
  workflow_dispatch:
  repository_dispatch:
    types:
      - hygraph-update
  schedule:
    - cron: "0 17 * * *"

permissions:
  contents: write

jobs:
  build-cv:
    if: "!contains(github.event.head_commit.message, '[skip ci]')"
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "20"

      - name: Sync Projects from Hygraph
        env:
          HYGRAPH_API: ${{ secrets.HYGRAPH_API }}
          HYGRAPH_API_TOKEN: ${{ secrets.HYGRAPH_API_TOKEN }}
        run: node scripts/sync-hygraph-projects.mjs

      - name: Compile LaTeX CV to PDF
        uses: xu-cheng/latex-action@v3
        with:
          root_file: main.tex
          compiler: pdflatex

      - name: Publish CV_Iktiar_Ramadani.pdf
        run: |
          if [ -f main.pdf ]; then
            cp main.pdf CV_Iktiar_Ramadani.pdf
            rm -f main.pdf
          fi

      - name: Commit updated proyek.tex & PDF
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add proyek.tex CV_Iktiar_Ramadani.pdf
          if ! git diff --cached --quiet; then
            git commit -m "chore(cv): sync Hygraph projects & rebuild CV PDF [skip ci]"
            git push
          else
            echo "No changes to CV."
          fi
