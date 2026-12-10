// Resolves `media.designAsset` keys to object URLs: image frames load through the task-scoped provider RPC.
// The previous URL stays shown until its replacement has loaded, so a changed image never flashes empty.
import { useEffect, useRef, useState } from "react";
import { base64ToBytes } from "../../domain/bytes.ts";
import { host } from "./host.ts";

export function useDesignAssetUrl(key: string): string | undefined {
	const [url, setUrl] = useState<string>();
	const current = useRef<string | undefined>(undefined);
	useEffect(
		() => () => {
			if (current.current) URL.revokeObjectURL(current.current);
		},
		[],
	);
	useEffect(() => {
		const [workspace, file] = JSON.parse(key) as [string, string, number];
		let live = true;
		host()
			.rpc<{ mime: string; data: string }>("asset", { workspace, file })
			.then((a) => {
				if (!live) return;
				const next = URL.createObjectURL(new Blob([base64ToBytes(a.data) as BlobPart], { type: a.mime }));
				if (current.current) URL.revokeObjectURL(current.current);
				current.current = next;
				setUrl(next);
			})
			.catch((e: unknown) => live && host().flash(`Could not load ${file}: ${e instanceof Error ? e.message : String(e)}`, "bad"));
		return () => {
			live = false;
		};
	}, [key]);
	return url;
}
