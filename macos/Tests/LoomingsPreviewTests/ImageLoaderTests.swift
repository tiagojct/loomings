import AppKit
import Foundation
import Testing
@testable import LoomingsPreview

@Suite("Preview image loader")
struct ImageLoaderTests {
    private func makeDirectory() throws -> URL {
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent("loomings-images-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private func pngData(width: Int, height: Int) -> Data {
        let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil,
            pixelsWide: width,
            pixelsHigh: height,
            bitsPerSample: 8,
            samplesPerPixel: 4,
            hasAlpha: true,
            isPlanar: false,
            colorSpaceName: .deviceRGB,
            bytesPerRow: 0,
            bitsPerPixel: 0
        )!
        return rep.representation(using: .png, properties: [:])!
    }

    private func size(of result: PreviewImageResult) -> NSSize? {
        if case .image(let image) = result { return image.size }
        return nil
    }

    @Test("Remote sources are blocked, never fetched")
    func remoteIsBlocked() {
        for raw in ["https://example.com/a.png", "http://example.com/a.png", "HTTPS://example.com/a.png", "ftp://example.com/a.png"] {
            guard case .blocked = PreviewImageLoader.load(raw, baseURL: URL(fileURLWithPath: "/tmp")) else {
                Issue.record("\(raw) was not blocked")
                continue
            }
        }
    }

    @Test("Untrusted documents block local paths and allow data URIs")
    func untrustedBlocksPaths() throws {
        let dir = try makeDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        let file = dir.appendingPathComponent("secret.png")
        try pngData(width: 24, height: 12).write(to: file)

        guard case .blocked = PreviewImageLoader.load(file.path, baseURL: nil, allowImagePaths: false) else {
            Issue.record("an absolute path was not blocked when allowImagePaths is false")
            return
        }
        guard case .blocked = PreviewImageLoader.load(file.absoluteString, baseURL: nil, allowImagePaths: false) else {
            Issue.record("a file:// URL was not blocked when allowImagePaths is false")
            return
        }
        let encoded = pngData(width: 6, height: 6).base64EncodedString()
        let uri = "data:image/png;base64,\(encoded)"
        #expect(size(of: PreviewImageLoader.load(uri, baseURL: nil, allowImagePaths: false))?.width == 6)
        #expect(size(of: PreviewImageLoader.load("secret.png", baseURL: dir))?.width == 24)
    }

    @Test("A relative path resolves against the document directory")
    func relativePath() throws {
        let dir = try makeDirectory()
        try pngData(width: 40, height: 20).write(to: dir.appendingPathComponent("a.png"))
        try FileManager.default.createDirectory(at: dir.appendingPathComponent("sub"), withIntermediateDirectories: true)

        let found = PreviewImageLoader.load("a.png", baseURL: dir)
        #expect(size(of: found)?.width == 40)

        let viaParent = PreviewImageLoader.load("../a.png", baseURL: dir.appendingPathComponent("sub"))
        #expect(size(of: viaParent)?.width == 40)

        guard case .missing = PreviewImageLoader.load("nope.png", baseURL: dir) else {
            Issue.record("a missing file was not reported missing")
            return
        }
        guard case .missing = PreviewImageLoader.load("a.png", baseURL: nil) else {
            Issue.record("a relative path without a document was not reported missing")
            return
        }
    }

    @Test("Percent-encoded paths and colons in file names resolve")
    func encodedPaths() throws {
        let dir = try makeDirectory()
        try pngData(width: 10, height: 10).write(to: dir.appendingPathComponent("my image.png"))
        try pngData(width: 12, height: 10).write(to: dir.appendingPathComponent("photo:1.png"))
        #expect(size(of: PreviewImageLoader.load("my%20image.png", baseURL: dir))?.width == 10)
        #expect(size(of: PreviewImageLoader.load("photo:1.png", baseURL: dir))?.width == 12)
    }

    @Test("Oversized files are refused")
    func fileSizeCap() throws {
        let dir = try makeDirectory()
        try pngData(width: 200, height: 200).write(to: dir.appendingPathComponent("big.png"))
        guard case .missing = PreviewImageLoader.load("big.png", baseURL: dir, maximumFileBytes: 100) else {
            Issue.record("a file over the cap was loaded")
            return
        }
    }

    @Test("Wide images are decoded at preview width")
    func downsamples() throws {
        let dir = try makeDirectory()
        try pngData(width: 3000, height: 100).write(to: dir.appendingPathComponent("wide.png"))
        let width = size(of: PreviewImageLoader.load("wide.png", baseURL: dir))?.width ?? 0
        #expect(width > 0 && width <= CGFloat(PreviewImageLoader.maximumPixels))
    }

    @Test("data: URIs load, and oversized ones do not")
    func dataURIs() throws {
        let encoded = pngData(width: 8, height: 8).base64EncodedString()
        let uri = "data:image/png;base64,\(encoded)"
        #expect(size(of: PreviewImageLoader.load(uri, baseURL: nil))?.width == 8)
        guard case .missing = PreviewImageLoader.load(uri, baseURL: nil, maximumDataBytes: 16) else {
            Issue.record("an oversized data URI was decoded")
            return
        }
        guard case .missing = PreviewImageLoader.load("data:image/png;base64,@@@", baseURL: nil) else {
            Issue.record("a malformed data URI was decoded")
            return
        }
    }

    @Test("DOCX image decoding returns PNG data and dimensions off the main thread")
    func docxImageDataUsesImageIO() async throws {
        let dir = try makeDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        try pngData(width: 24, height: 12).write(to: dir.appendingPathComponent("local.png"))
        let inlinePNG = pngData(width: 6, height: 4)
        let inlineURI = "data:image/png;base64,\(inlinePNG.base64EncodedString())"

        let decoded: (Bool, PreviewImageExportData?, PreviewImageExportData?) =
            await withCheckedContinuation { continuation in
                DispatchQueue.global(qos: .userInitiated).async {
                    let local = PreviewImageLoader.loadForExport("local.png", baseURL: dir)
                    let inline = PreviewImageLoader.loadForExport(
                        inlineURI,
                        baseURL: nil,
                        allowImagePaths: false
                    )
                    continuation.resume(returning: (Thread.isMainThread, local, inline))
                }
            }

        let pngSignature = Data([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        #expect(!decoded.0)
        #expect(decoded.1?.pixelWidth == 24)
        #expect(decoded.1?.pixelHeight == 12)
        #expect(decoded.1?.pngData.starts(with: pngSignature) == true)
        #expect(decoded.2?.pixelWidth == 6)
        #expect(decoded.2?.pixelHeight == 4)
        #expect(decoded.2?.pngData.starts(with: pngSignature) == true)
    }

    @Test("An image edited on disk gets a new cache key")
    func cacheKeyFollowsFile() throws {
        let dir = try makeDirectory()
        let file = dir.appendingPathComponent("a.png")
        try pngData(width: 4, height: 4).write(to: file)
        let first = PreviewImageLoader.cacheKey("a.png", baseURL: dir)
        try FileManager.default.setAttributes(
            [.modificationDate: Date().addingTimeInterval(60)],
            ofItemAtPath: file.path
        )
        let second = PreviewImageLoader.cacheKey("a.png", baseURL: dir)
        #expect(first != second)
        #expect(PreviewImageLoader.cacheKey("https://example.com/a.png", baseURL: dir) == "https://example.com/a.png")
    }

    @Test("An encoded destination, as a dropped image writes it, finds its file")
    func encodedDestination() throws {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let pixel = try #require(Data(base64Encoded: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="))
        try pixel.write(to: dir.appendingPathComponent("my photo (1) 50%.png"))
        #expect(PreviewURL.sanitizedImage("./my%20photo%20%281%29%2050%25.png") != nil)
        guard case .image = PreviewImageLoader.load("./my%20photo%20%281%29%2050%25.png", baseURL: dir) else {
            Issue.record("the encoded destination did not load")
            return
        }
    }
}
