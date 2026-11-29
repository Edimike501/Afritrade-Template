#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TARGET_DIR="${1:-$ROOT_DIR/../afritrade-public}"

if [ ! -d "$TARGET_DIR" ]; then
  echo "Error: Target directory $TARGET_DIR does not exist. Set it up first."
  exit 1
fi

echo "==> Syncing working tree from $(basename "$ROOT_DIR") to $(basename "$TARGET_DIR")..."
rsync -av --delete \
  --exclude '.git' \
  --exclude '.env*' \
  --exclude 'node_modules' \
  --exclude '.next' \
  --exclude 'dist' \
  --exclude '.turbo' \
  --exclude '.swc' \
  --exclude '.DS_Store' \
  --exclude '.github/workflows/deploy.yml' \
  --exclude '.github/workflows/ci.yml' \
  --exclude '.agents' \
  --exclude 'docs/defense' \
  --exclude 'scripts/sync-portfolio.sh' \
  "$ROOT_DIR/" "$TARGET_DIR/"

cd "$TARGET_DIR"

echo "==> Applying automated portfolio sanitization..."

# 1. Strip local absolute paths in documentation & design exports
sed -i '' 's#file:///Users/[^/][^/]*/Documents/GitHub/afritrade-[^/]*/##g' docs/SCRIPTS.md design/stitch/exports/INDEX.md 2>/dev/null || \
sed -i 's#file:///Users/[^/][^/]*/Documents/GitHub/afritrade-[^/]*/##g' docs/SCRIPTS.md design/stitch/exports/INDEX.md 2>/dev/null || true

# 2. Anonymize live cloud infrastructure URLs and personal username
sed -i '' 's#https://afritrade-api-staging\.onrender\.com#https://api-staging.example.com#g' docs/INFRA.md 2>/dev/null || true
sed -i '' 's#https://afritrade-api\.onrender\.com#https://api.example.com#g' docs/INFRA.md 2>/dev/null || true
sed -i '' 's#https://afritrade-staging\.vercel\.app#https://staging.example.com#g' docs/INFRA.md 2>/dev/null || true
sed -i '' 's#https://afritrade-admin-staging\.vercel\.app#https://admin-staging.example.com#g' docs/INFRA.md 2>/dev/null || true
sed -i '' 's#https://afritrade\.vercel\.app#https://app.example.com#g' docs/INFRA.md 2>/dev/null || true
sed -i '' 's#https://admin\.afritrade\.vercel\.app#https://admin.example.com#g' docs/INFRA.md 2>/dev/null || true
sed -i '' 's#okaforfavour#<your-github-username>#g' docs/INFRA.md 2>/dev/null || true

# 3. Sanitize demo credentials across documentation and seeds
sed -i '' 's#ChangeMe123!#Admin123!@##g' apps/api/prisma/seed/seed.ts apps/api/.env.example README.md scripts/ci/make-smoke-env.sh 2>/dev/null || true
sed -i '' 's#Demo12345!#Password123!#g' apps/api/prisma/seed/seed.ts apps/api/.env.example README.md 2>/dev/null || true

# 4. Enforce strict auth fallbacks and remove password rewrite in auth.service.ts
node -e '
const fs = require("fs");
const file = "apps/api/src/modules/auth/auth.service.ts";
if (fs.existsSync(file)) {
  let content = fs.readFileSync(file, "utf8");
  // Replace login demo fallback
  content = content.replace(
    /\/\/ 2\. Fallback for demo accounts[\s\S]*?valid = true;\s*\}\s*\}\s*\}\s*\}/,
    `// 2. Fallback for demo accounts strictly using Password123!
      const isDemoAccount =
        user.email.endsWith("@afritrade.test") || user.email.endsWith("@example.com");

      if (isDemoAccount) {
        const crypto = await import("node:crypto");
        const demoPwd = "Password123!";
        const demoSha = crypto.createHash("sha256").update(demoPwd).digest("hex");
        if (input.password === demoPwd || input.password === demoSha) {
          valid =
            (await bcrypt.compare(demoPwd, user.passwordHash)) ||
            (await bcrypt.compare(demoSha, user.passwordHash));
        }
      }`
  );
  // Replace adminLogin fallback
  content = content.replace(
    /if \(!valid\) \{\s*const crypto = await import\("node:crypto"\);\s*const ADMIN_PASSWORDS = Array\.from\([\s\S]*?valid = true;\s*\}\s*\}\s*\}/,
    `if (!valid) {
      const crypto = await import("node:crypto");
      const adminPwd = "Admin123!@#";
      const adminSha = crypto.createHash("sha256").update(adminPwd).digest("hex");
      if (input.password === adminPwd || input.password === adminSha) {
        valid =
          (await bcrypt.compare(adminPwd, user.passwordHash)) ||
          (await bcrypt.compare(adminSha, user.passwordHash));
      }
    }`
  );
  fs.writeFileSync(file, content, "utf8");
}
'

# 5. Ensure public ci.yml exists
mkdir -p .github/workflows
if [ ! -f .github/workflows/ci.yml ]; then
  cat << 'EOF' > .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main, staging, 'feature/**', 'fix/**']
  pull_request:
    branches: [main, staging]

permissions:
  contents: read

jobs:
  checks:
    name: Lint, Typecheck & Unit Tests
    timeout-minutes: 15
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter @afritrade/shared build
      - run: pnpm run lint
      - run: pnpm run typecheck
      - run: pnpm test
EOF
fi

echo "==> Running security & sanitization scan on portfolio tree..."
if grep -rniE "file:///Users/" --exclude="sync-portfolio.sh" .; then
  echo "❌ Error: Forbidden local absolute path links ('file:///Users/') found in portfolio tree!"
  exit 1
fi

if grep -rniE "(sk_live_|pk_live_)" --exclude-dir=docs --exclude-dir=scripts --exclude-dir=.git .; then
  echo "❌ Error: Potential live payment keys found in code/config!"
  exit 1
fi

echo "==> Staging changes in portfolio repository..."
git add -A

if git diff --staged --quiet; then
  echo "✅ No changes to commit. Portfolio is already up to date."
else
  COMMIT_DATE="$(date +'%Y-%m-%d %H:%M')"
  git commit -m "chore(sync): update platform snapshot ($COMMIT_DATE)"
  echo "✅ Changes committed successfully to portfolio repository."
  echo "🚀 Ready to push. Run: cd \"$TARGET_DIR\" && git push"
fi
