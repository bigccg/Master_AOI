import { computeAppBase } from "./appBase";
test("folder root", () => expect(computeAppBase("/master_aoi/")).toBe("/master_aoi"));
test("page file", () => expect(computeAppBase("/master_aoi/programs.html")).toBe("/master_aoi"));
test("nested folder", () => expect(computeAppBase("/a/b/index.html")).toBe("/a/b"));
test("dev server root", () => expect(computeAppBase("/index.html")).toBe(""));
