// Every test starts from the same page: an empty body, no style on <html>, the
// config's viewport, no emulated media, and the pointer resting at the corner.

import { afterEach, beforeEach } from "vitest";
import { resetPage } from "./helpers.ts";

beforeEach(resetPage);
afterEach(resetPage);
