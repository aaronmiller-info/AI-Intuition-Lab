/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as activities_beTheModel from "../activities/beTheModel.js";
import type * as activities_check from "../activities/check.js";
import type * as activities_registry from "../activities/registry.js";
import type * as activities_trainTheNetwork from "../activities/trainTheNetwork.js";
import type * as backchannel from "../backchannel.js";
import type * as grouping_adapter from "../grouping/adapter.js";
import type * as grouping_prompt from "../grouping/prompt.js";
import type * as lib_engine from "../lib/engine.js";
import type * as lib_nicknames from "../lib/nicknames.js";
import type * as rooms from "../rooms.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "activities/beTheModel": typeof activities_beTheModel;
  "activities/check": typeof activities_check;
  "activities/registry": typeof activities_registry;
  "activities/trainTheNetwork": typeof activities_trainTheNetwork;
  backchannel: typeof backchannel;
  "grouping/adapter": typeof grouping_adapter;
  "grouping/prompt": typeof grouping_prompt;
  "lib/engine": typeof lib_engine;
  "lib/nicknames": typeof lib_nicknames;
  rooms: typeof rooms;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  presence: import("@convex-dev/presence/_generated/component.js").ComponentApi<"presence">;
};
