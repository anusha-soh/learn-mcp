import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [cloudflareTest({ config: true })],
	// In WSL on /mnt/c, the first Worker request can take over 15s to cold-start
	// across the Windows drive bridge, which exceeds Vitest's 5s default timeout.
	test: { testTimeout: 30_000 },
});
