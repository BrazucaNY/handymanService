function htmlToCleanMarkdown(html, pageUrl) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']description["'][^>]*>/i);

  const decode = (s) =>
    (s || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const title = decode(titleMatch ? titleMatch[1] : "Here Handyman");
  const desc = decode(descMatch ? descMatch[1] : "");

  // Strip scripts, styles, nav, footer, svgs, noscript
  let body = html.replace(/<head[\s\S]*?<\/head>/i, "");
  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  // Convert structural tags to markdown
  body = body
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, t) => `\n# ${decode(t.replace(/<[^>]+>/g, ""))}\n`)
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, t) => `\n## ${decode(t.replace(/<[^>]+>/g, ""))}\n`)
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, t) => `\n### ${decode(t.replace(/<[^>]+>/g, ""))}\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- ${decode(t.replace(/<[^>]+>/g, ""))}`)
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, t) => `\n${decode(t.replace(/<[^>]+>/g, ""))}\n`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const lines = body
    .split("\n")
    .map((l) => decode(l))
    .filter((l) => l.length > 0);

  // Deduplicate adjacent identical lines and keep concise
  const cleaned = [];
  for (const line of lines) {
    if (cleaned[cleaned.length - 1] !== line) cleaned.push(line);
  }

  return [
    `# ${title}`,
    desc ? `\n> ${desc}` : "",
    `\n**Canonical URL**: ${pageUrl}`,
    `**Business**: Here Handyman | White Plains & Westchester County, NY | Call or Text: (516) 350-0801 | 5.0 ★ (43 Verified Google Reviews)`,
    `**Pricing**: 100% Free Custom Estimates Based on Project Photos and Scope (No Hourly Rates, No Generic Price Sheets)`,
    `\n---\n`,
    cleaned.join("\n\n").slice(0, 14000),
    `\n---\n`,
    `## AI Knowledge Base & Direct Booking`,
    `- Full AI Knowledge Base: https://www.herehandyman.com/llms-full.txt`,
    `- Concise AI Index: https://www.herehandyman.com/llms.txt`,
    `- Book Online: https://www.herehandyman.com/book`,
    `- Call or Text Photos for a Free Custom Estimate: (516) 350-0801`
  ]
    .filter(Boolean)
    .join("\n");
}

export default async (request, context) => {
  const url = new URL(request.url);

  // 301 redirect default Netlify subdomain to canonical www domain
  if (url.hostname === "davidthehandyman.netlify.app") {
    return Response.redirect(`https://www.herehandyman.com${url.pathname}${url.search}`, 301);
  }

  // 301 redirect /index.html to / to eliminate canonical duplicate
  if (url.pathname === "/index.html") {
    return Response.redirect(new URL("/", request.url), 301);
  }

  // 301 redirects for legacy & commonly crawled URLs to eliminate Search Console 404 alerts
  const normalizedPath = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "").toLowerCase() : "/";
  const legacyRedirects = {
    "/book-appointment": "/book",
    "/book-appointment.html": "/book",
    "/book-online": "/book",
    "/book.": "/book",
    "/schedule": "/book",
    "/schedule.html": "/book",
    "/offer": "/book",
    "/offer.html": "/book",
    "/offers": "/book",
    "/estimate": "/book",
    "/estimates": "/book",
    "/quote": "/book",
    "/our-services": "/services",
    "/our-services.html": "/services",
    "/service": "/services",
    "/service/electrical": "/electrical-repairs",
    "/service/handyman": "/general-repairs",
    "/service/painting": "/interior-painting",
    "/service/plumbing": "/plumbing-repairs",
    "/service/renovation": "/kitchen-remodeling",
    "/service/carpentry": "/carpentry-shelving",
    "/service/drywall": "/drywall-repair",
    "/service/tv-mounting": "/tv-mounting",
    "/service/furniture-assembly": "/furniture-assembly",
    "/service/bathroom": "/bathroom-renovation",
    "/pricing": "/services",
    "/price": "/services",
    "/contact-us": "/contact",
    "/about-us": "/about",
    "/warranty": "/about",
    "/financing": "/services",
    "/portfolio": "/gallery",
    "/testimonials": "/reviews",
    "/faq": "/",
    "/faqs": "/",
    "/handyman-faq": "/",
    "/handyman-faq.html": "/",
    "/home": "/",
    "/index1": "/",
    "/index1.html": "/",
    "/1index": "/",
    "/1index.html": "/",
    "/reviews/index": "/reviews",
    "/reviews/index.html": "/reviews",
    "/ai-booking-test": "/book",
    "/ai-booking-test.html": "/book",
    "/privacy": "/privacy-policy",
    "/privacy.html": "/privacy-policy"
  };
  if (legacyRedirects[normalizedPath]) {
    return Response.redirect(new URL(legacyRedirects[normalizedPath], request.url), 301);
  }

  const accept = request.headers.get("accept") || "";

  // Exclude static assets, XML sitemaps, robots, and serverless functions
  if (
    url.pathname.startsWith("/.netlify") ||
    /\.(png|jpg|jpeg|webp|gif|svg|ico|css|js|woff|woff2|ttf|eot|xml|txt|json)$/i.test(url.pathname)
  ) {
    return context.next();
  }

  // Handle Accept: text/markdown negotiation for AI agents
  if (accept.includes("text/markdown")) {
    const res = await context.next();

    // Agent-friendly 404s with Markdown guidance
    if (res.status === 404) {
      const markdown404 = `# 404 - Page Not Found

The requested page does not exist on Here Handyman (Westchester County, NY handyman services).

## Available Resources for AI Agents:
- **Sitemap**: [sitemap.xml](https://www.herehandyman.com/sitemap.xml)
- **LLMS Index**: [llms.txt](https://www.herehandyman.com/llms.txt)
- **Full LLMS Index**: [llms-full.txt](https://www.herehandyman.com/llms-full.txt)
- **Homepage**: [Here Handyman](https://www.herehandyman.com/)
- **Services**: [Our Services](https://www.herehandyman.com/services)
- **Book Appointment**: [Book Online](https://www.herehandyman.com/book)

## Contact:
Call or text: (516) 350-0801 | Email: info@herehandyman.com
`;
      return new Response(markdown404, {
        status: 404,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Vary": "Accept, Accept-Encoding",
          "Cache-Control": "public, max-age=0, must-revalidate",
          "X-Robots-Tag": "noindex, nofollow, noarchive"
        }
      });
    }

    // Never expose private paths via markdown negotiation
    if (/^\/(login|dashboard|timer|merge-photos|admin|CRM|scratch)/i.test(url.pathname)) {
      return res;
    }

    // Serve llms.txt directly on homepage /
    if (url.pathname === "/" || url.pathname === "") {
      try {
        const llmsRes = await fetch(new URL("/llms.txt", request.url));
        const llmsText = await llmsRes.text();
        return new Response(llmsText, {
          status: 200,
          headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            "Vary": "Accept, Accept-Encoding",
            "Cache-Control": "public, max-age=3600, must-revalidate"
          }
        });
      } catch (_err) {
        // Fall through to HTML conversion below
      }
    }

    // For all subpages (town pages, service pages, blog guides), convert THAT page's actual HTML to clean Markdown
    const contentType = res.headers.get("content-type") || "";
    if (res.status === 200 && contentType.includes("text/html")) {
      try {
        const html = await res.text();
        const md = htmlToCleanMarkdown(html, `https://www.herehandyman.com${url.pathname}`);
        return new Response(md, {
          status: 200,
          headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            "Vary": "Accept, Accept-Encoding",
            "Cache-Control": "public, max-age=3600, must-revalidate"
          }
        });
      } catch (_err) {
        // Fall through to normal response
      }
    }
  }

  // Normal HTML/browser response
  const response = await context.next();

  // Safe header modification: clone headers to prevent immutable headers TypeError
  const newHeaders = new Headers(response.headers);
  newHeaders.set("Vary", "Accept, Accept-Encoding");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders
  });
};
