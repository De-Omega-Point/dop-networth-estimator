# Custom Domain Checklist (Vercel)

Use this after your repo is on GitHub and deployed on Vercel.

## 1) Choose the domain
- Keep it short, pronounceable, brand-aligned.
- Consider buying `.com` + `.com.au` to protect the name.
- Decide canonical: `www` vs non-`www`.

## 2) Deploy on Vercel
- Vercel → New Project → Import GitHub repo → Deploy.
- Build: `npm run build` • Output: `dist`.

## 3) Add domain in Vercel
- Project → Settings → Domains → add your domain.
- Follow Vercel’s DNS instructions exactly.

## 4) DNS basics
- Apex (`example.com`): often A record (Vercel shows IP).
- Subdomain (`app.example.com`): CNAME to Vercel target.

## 5) SSL + redirects
- Vercel provisions SSL after verification.
- Ensure `http→https` and non-canonical → canonical redirects.
- Test both variants in a browser.
