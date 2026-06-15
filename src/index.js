const PRODUCT_URL =
	"https://ohuhu.com/products/ohuhu-x-bobbie-goods-honolulu-b-48-colors-dual-tips-alcohol-art-markers.js";

const TRACKED_VARIANTS = [
	{ id: "51218488525087", label: "EU Warehouse to Europe" },
	{ id: "51218488557855", label: "UK Warehouse to UK Only" },
];

async function randomJitter() {
	const ms = Math.floor(Math.random() * 90_000);
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function checkStock(env) {
	await randomJitter();

	const res = await fetch(PRODUCT_URL, {
		headers: {
			"User-Agent":
				"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
			Accept: "application/json",
		},
	});

	if (!res.ok) {
		console.error(`Fetch failed: ${res.status}`);
		return;
	}

	const data = await res.json();
	const variants = data.variants;

	for (const target of TRACKED_VARIANTS) {
		const variant = variants.find((v) => String(v.id) === target.id);
		if (!variant) continue;

		const currentlyAvailable = variant.available;
		const kvKey = `stock_${target.id}`;

		const lastKnownRaw = await env.STOCK_STATE.get(kvKey);
		const lastKnown = lastKnownRaw === null ? false : lastKnownRaw === "true";

		console.log(`[${target.label}] available=${currentlyAvailable}, lastKnown=${lastKnown}`);

		if (currentlyAvailable !== lastKnown) {
			await env.STOCK_STATE.put(kvKey, String(currentlyAvailable));

			if (currentlyAvailable) {
				await sendDiscordAlert(env, target.label, variant);
			} else {
				console.log(`${target.label} went out of stock.`);
			}
		} else {
			console.log(`${target.label} — no change.`);
		}
	}
}

async function sendDiscordAlert(env, label, variant) {
	const productLink =
		"https://ohuhu.com/products/ohuhu-x-bobbie-goods-honolulu-b-48-colors-dual-tips-alcohol-art-markers";

	const message = {
		embeds: [
			{
				title: "🟢 Back In Stock!",
				description: `**${label}** is now available!`,
				color: 0x00c853,
				fields: [
					{ name: "Product", value: "Ohuhu x Bobbie Goods Honolulu B 48 Markers" },
					{ name: "SKU", value: variant.sku, inline: true },
					{ name: "Price", value: `£${(variant.price / 100).toFixed(2)}`, inline: true },
					{ name: "Link", value: productLink },
				],
				timestamp: new Date().toISOString(),
			},
		],
	};

	const webhookRes = await fetch(env.DISCORD_WEBHOOK_URL, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(message),
	});

	if (!webhookRes.ok) {
		console.error(`Discord webhook failed: ${webhookRes.status}`);
	} else {
		console.log(`✅ Alert sent for ${label}`);
	}
}

export default {
	async fetch(req) {
		const url = new URL(req.url);
		url.pathname = "/__scheduled";
		url.searchParams.append("cron", "*/5 * * * *");
		return new Response(`To test: curl ${url.href}`);
	},

	async scheduled(event, env, ctx) {
		ctx.waitUntil(checkStock(env));
	},
};