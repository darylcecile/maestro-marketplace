import { Designer, defineSurfaces } from "@maestro/extensions";

/** Maestro draws the whole Design workspace with its host Designer specialist, which calls the provider RPC methods. */
function DesignSurface() {
	return <Designer protocol={1} />;
}

export const ui = defineSurfaces({ default: DesignSurface });
