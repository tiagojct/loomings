import AppKit
import LoomingsPreview

@MainActor
final class PreviewTextView: NSTextView, NSTextViewDelegate {
    private struct ImageTask {
        let token: UUID
        let operation: BlockOperation
    }

    var onScroll: (() -> Void)?

    private(set) var blocks: [PreviewBlock] = []
    private var blockRanges: [NSRange] = []
    private var documentURL: URL?
    private var allowImagePaths = true
    private var imageCache: [String: NSImage] = [:]
    private var imageTasks: [String: ImageTask] = [:]
    private let imageQueue: OperationQueue = {
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 4
        queue.qualityOfService = .userInitiated
        return queue
    }()
    var imageLoaderForTesting: ((String, URL?, Bool) -> PreviewImageResult)?
    var imageTaskCountForTesting: Int { imageTasks.count }
    var imageQueueOperationCountForTesting: Int { imageQueue.operationCount }
    private var scrollObserver: NSObjectProtocol?
    private let renderer = PreviewRenderer(producesHTML: false)

    convenience init() {
        self.init(frame: .zero, textContainer: nil)
    }

    override init(frame frameRect: NSRect, textContainer container: NSTextContainer?) {
        if let container {
            super.init(frame: frameRect, textContainer: container)
        } else {
            let storage = NSTextStorage()
            let layoutManager = NSLayoutManager()
            storage.addLayoutManager(layoutManager)
            let made = NSTextContainer(
                size: NSSize(width: frameRect.width, height: CGFloat.greatestFiniteMagnitude)
            )
            made.widthTracksTextView = true
            layoutManager.addTextContainer(made)
            super.init(frame: frameRect, textContainer: made)
        }
        isEditable = false
        isSelectable = true
        isRichText = true
        drawsBackground = true
        backgroundColor = .textBackgroundColor
        textContainerInset = NSSize(width: 24, height: 24)
        isVerticallyResizable = true
        isHorizontallyResizable = false
        minSize = .zero
        maxSize = NSSize(
            width: CGFloat.greatestFiniteMagnitude,
            height: CGFloat.greatestFiniteMagnitude
        )
        autoresizingMask = [.width]
        usesFindBar = false
        isAutomaticLinkDetectionEnabled = false
        linkTextAttributes = [
            .foregroundColor: NSColor.linkColor,
            .underlineStyle: NSUnderlineStyle.single.rawValue,
        ]
        setAccessibilityLabel("Document preview")
        delegate = self

        if let container = textContainer {
            container.widthTracksTextView = true
            container.heightTracksTextView = false
            container.containerSize = NSSize(width: 0, height: CGFloat.greatestFiniteMagnitude)
        }
    }

    private var placeholderTheme = PreviewTheme.standard

    /// The block lit because the pointer is over its source (Split view).
    var highlightedBlockIndex: Int? {
        didSet { if highlightedBlockIndex != oldValue { needsDisplay = true } }
    }
    /// The block under the pointer, or nil when it leaves the preview.
    var onPointerBlock: ((PreviewBlock?) -> Void)?
    private var highlightColor: NSColor = .selectedTextBackgroundColor
    private var pointerArea: NSTrackingArea?

    func setHighlightColor(_ color: NSColor) {
        highlightColor = color
        needsDisplay = true
    }

    func blockIndex(atCharacter index: Int) -> Int? {
        var low = 0
        var high = blockRanges.count - 1
        while low <= high {
            let mid = (low + high) / 2
            let range = blockRanges[mid]
            if index < range.location {
                high = mid - 1
            } else if index >= range.location + range.length {
                low = mid + 1
            } else {
                return mid
            }
        }
        return nil
    }

    /// A text view keeps this command for the completion list. The preview
    /// has none, so Escape goes up to the column.
    override func cancelOperation(_ sender: Any?) {
        nextResponder?.tryToPerform(#selector(cancelOperation(_:)), with: sender)
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let pointerArea { removeTrackingArea(pointerArea) }
        let area = NSTrackingArea(
            rect: .zero,
            options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self
        )
        addTrackingArea(area)
        pointerArea = area
    }

    override func mouseMoved(with event: NSEvent) {
        super.mouseMoved(with: event)
        guard let onPointerBlock else { return }
        let point = convert(event.locationInWindow, from: nil)
        let index = characterIndexForInsertion(at: point)
        onPointerBlock(blockIndex(atCharacter: index).map { blocks[$0] })
    }

    override func mouseExited(with event: NSEvent) {
        super.mouseExited(with: event)
        onPointerBlock?(nil)
    }

    override func drawBackground(in rect: NSRect) {
        super.drawBackground(in: rect)
        guard let index = highlightedBlockIndex,
              blockRanges.indices.contains(index),
              let layoutManager, let container = textContainer else { return }
        let glyphs = layoutManager.glyphRange(forCharacterRange: blockRanges[index], actualCharacterRange: nil)
        var bounds = layoutManager.boundingRect(forGlyphRange: glyphs, in: container)
        let origin = textContainerOrigin
        bounds.origin.x = origin.x - 8
        bounds.origin.y += origin.y - 4
        bounds.size.width = container.size.width + 16
        bounds.size.height += 8
        highlightColor.setFill()
        NSBezierPath(roundedRect: bounds, xRadius: 4, yRadius: 4).fill()
    }

    func applyTheme(_ theme: PreviewTheme) {
        renderer.theme = theme
        placeholderTheme = theme
        backgroundColor = theme.background
        textColor = theme.textColor
        insertionPointColor = theme.linkColor
        selectedTextAttributes = [.backgroundColor: theme.quoteBorderColor.withAlphaComponent(0.25)]
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("PreviewTextView is created in code")
    }

    deinit {
        imageQueue.cancelAllOperations()
        if let scrollObserver {
            NotificationCenter.default.removeObserver(scrollObserver)
        }
    }

    // MARK: - Rendering

    func render(source: String, documentURL: URL?, allowImagePaths: Bool = true) {
        let rendered = renderer.render(source: source, documentURL: documentURL)
        render(rendered, documentURL: documentURL, allowImagePaths: allowImagePaths)
    }

    func render(_ rendered: PreviewDocument, documentURL: URL?, allowImagePaths: Bool = true) {
        let previousDocumentURL = self.documentURL
        let previousAllowImagePaths = self.allowImagePaths
        self.documentURL = documentURL
        self.allowImagePaths = allowImagePaths

        let topLine = topSourceLine()
        let previous = blocks
        let previousRanges = blockRanges
        let next = rendered.blocks

        var prefix = 0
        while prefix < min(previous.count, next.count),
              same(previous[prefix], next[prefix]) {
            prefix += 1
        }

        var suffix = 0
        while suffix < min(previous.count - prefix, next.count - prefix),
              same(previous[previous.count - 1 - suffix], next[next.count - 1 - suffix]) {
            suffix += 1
        }

        guard let storage = textStorage else { return }
        storage.beginEditing()

        let documentChanged = previousDocumentURL != documentURL || previousAllowImagePaths != allowImagePaths
        if previous.isEmpty || documentChanged || (prefix == 0 && suffix == 0) {
            storage.setAttributedString(rendered.attributed)
        } else {
            // prefix can equal previous.count when every old block is also a
            // prefix of the new document (including an identical render, or a
            // pure append). Indexing previousRanges[prefix] would then be out
            // of bounds, which was the writing crash.
            let oldStart: Int
            if prefix < previousRanges.count {
                oldStart = previousRanges[prefix].location
            } else if let last = previousRanges.last {
                oldStart = last.location + last.length
            } else {
                oldStart = 0
            }

            let oldLast = previous.count - suffix - 1
            let oldEnd: Int
            if oldLast >= prefix, previousRanges.indices.contains(oldLast) {
                let range = previousRanges[oldLast]
                oldEnd = range.location + range.length
            } else {
                oldEnd = oldStart
            }

            let replacement = NSMutableAttributedString()
            let newLast = next.count - suffix
            if prefix < newLast, next.indices.contains(prefix), newLast <= next.count {
                for block in next[prefix..<newLast] {
                    replacement.append(block.attributed)
                }
            }
            if oldEnd >= oldStart {
                storage.replaceCharacters(
                    in: NSRange(location: oldStart, length: oldEnd - oldStart),
                    with: replacement
                )
            }
        }

        storage.endEditing()

        blocks = next
        recomputeRanges()
        if let index = highlightedBlockIndex, !blocks.indices.contains(index) {
            highlightedBlockIndex = nil
        }
        loadImages()
        resizeToFit()
        restoreScroll(to: topLine)
        needsDisplay = true
    }

    func resizeToFit() {
        guard let layoutManager, let container = textContainer,
              let scrollView = enclosingScrollView else {
            return
        }
        layoutManager.ensureLayout(for: container)
        let used = layoutManager.usedRect(for: container).height
        let height = max(
            used + textContainerInset.height * 2,
            scrollView.contentSize.height
        )
        guard abs(frame.height - height) > 0.5 else { return }
        setFrameSize(NSSize(width: frame.width, height: height))
    }

    /// Same visible text. Source lines are not compared: they move whenever
    /// text above changes, and `blocks` is replaced on every render, so the
    /// scroll mapping stays right without rewriting unchanged text. A reused
    /// block is the same object, which makes the common case a pointer check.
    private func same(_ left: PreviewBlock, _ right: PreviewBlock) -> Bool {
        left.kind == right.kind
            && (left.attributed === right.attributed || left.attributed.isEqual(to: right.attributed))
    }

    private func recomputeRanges() {
        blockRanges = []
        blockRanges.reserveCapacity(blocks.count)
        var location = 0
        for block in blocks {
            blockRanges.append(NSRange(location: location, length: block.attributed.length))
            location += block.attributed.length
        }
    }

    // MARK: - Scroll mapping

    func topSourceLine() -> Double? {
        guard !blocks.isEmpty,
              let layoutManager,
              let container = textContainer,
              let scrollView = enclosingScrollView else {
            return nil
        }

        let top = scrollView.contentView.bounds.minY
        let point = NSPoint(x: 0, y: top + textContainerInset.height)
        let glyph = layoutManager.glyphIndex(for: point, in: container)
        let character = layoutManager.characterIndexForGlyph(at: glyph)

        guard let index = blockIndex(containing: character),
              let block = blocks[safe: index],
              blockRanges.indices.contains(index) else {
            return Double(blocks.first?.sourceLine ?? 0)
        }

        let range = blockRanges[index]
        let blockTop = layoutManager.boundingRect(
            forGlyphRange: layoutManager.glyphRange(
                forCharacterRange: NSRange(location: range.location, length: 1),
                actualCharacterRange: nil
            ),
            in: container
        ).minY
        let blockHeight = max(1, blockHeight(at: index))
        let fraction = min(1, max(0, (top + textContainerInset.height - blockTop) / blockHeight))
        let nextLine = blocks[safe: index + 1]?.sourceLine ?? (block.sourceLine + 1)
        let span = Double(max(1, nextLine - block.sourceLine))
        return Double(block.sourceLine) + fraction * span
    }

    func scroll(toSourceLine line: Double) {
        guard !blocks.isEmpty else { return }
        let target = max(0, line)
        var best = 0
        for (index, block) in blocks.enumerated() {
            if Double(block.sourceLine) <= target { best = index } else { break }
        }

        guard blockRanges.indices.contains(best),
              let layoutManager,
              let container = textContainer,
              let scrollView = enclosingScrollView else {
            return
        }

        let range = blockRanges[best]
        let glyphRange = layoutManager.glyphRange(
            forCharacterRange: NSRange(location: range.location, length: 1),
            actualCharacterRange: nil
        )
        let rect = layoutManager.boundingRect(forGlyphRange: glyphRange, in: container)
        let maximum = max(0, bounds.height - scrollView.contentView.bounds.height)
        let y = min(max(0, rect.minY - textContainerInset.height), maximum)
        scrollView.contentView.scroll(to: NSPoint(x: 0, y: y))
        scrollView.reflectScrolledClipView(scrollView.contentView)
    }

    func observeScrolling(in scrollView: NSScrollView) {
        if let scrollObserver {
            NotificationCenter.default.removeObserver(scrollObserver)
        }
        scrollView.contentView.postsBoundsChangedNotifications = true
        scrollObserver = NotificationCenter.default.addObserver(
            forName: NSView.boundsDidChangeNotification,
            object: scrollView.contentView,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.onScroll?()
            }
        }
    }

    private func blockIndex(containing character: Int) -> Int? {
        guard !blockRanges.isEmpty else { return nil }
        var low = 0
        var high = blockRanges.count
        while low < high {
            let mid = (low + high) / 2
            let range = blockRanges[mid]
            if range.location + range.length <= character {
                low = mid + 1
            } else {
                high = mid
            }
        }
        return low < blockRanges.count ? low : blockRanges.count - 1
    }

    private func blockHeight(at index: Int) -> CGFloat {
        guard let layoutManager, let container = textContainer,
              blockRanges.indices.contains(index) else {
            return 1
        }
        let range = blockRanges[index]
        guard range.length > 0 else { return 1 }
        let glyphRange = layoutManager.glyphRange(
            forCharacterRange: range,
            actualCharacterRange: nil
        )
        return layoutManager.boundingRect(forGlyphRange: glyphRange, in: container).height
    }

    private func restoreScroll(to line: Double?) {
        guard let line else { return }
        DispatchQueue.main.async { [weak self] in
            self?.scroll(toSourceLine: line)
        }
    }

    // MARK: - Images

    private func loadImages() {
        guard let storage = textStorage else { return }
        let full = NSRange(location: 0, length: storage.length)
        let base = documentURL?.deletingLastPathComponent()
        let allowPaths = allowImagePaths
        var requests: [String: (raw: String, cacheKey: String)] = [:]
        storage.enumerateAttribute(.loomingsImageURL, in: full) { [weak self] value, range, _ in
            guard let self, let raw = value as? String, !raw.isEmpty else { return }
            let key = PreviewImageLoader.cacheKey(raw, baseURL: base)
            if allowPaths || raw.lowercased().hasPrefix("data:image/"),
               let image = self.imageCache[key] {
                self.applyImage(image, raw: raw)
                return
            }
            let taskKey = "\(allowPaths)\u{0}\(raw)\u{0}\(key)"
            requests[taskKey] = (raw, key)
        }

        let currentKeys = Set(requests.keys)
        for taskKey in Array(imageTasks.keys) where !currentKeys.contains(taskKey) {
            imageTasks.removeValue(forKey: taskKey)?.operation.cancel()
        }

        for (taskKey, request) in requests where imageTasks[taskKey] == nil {
            let token = UUID()
            let raw = request.raw
            let key = request.cacheKey
            let loader = imageLoaderForTesting
            let operation = BlockOperation()
            operation.addExecutionBlock { [weak self, weak operation] in
                guard let operation, !operation.isCancelled else { return }
                let result = loader?(raw, base, allowPaths)
                    ?? PreviewImageLoader.load(raw, baseURL: base, allowImagePaths: allowPaths)
                guard !operation.isCancelled else { return }
                DispatchQueue.main.async {
                    guard let self else { return }
                    guard self.imageTasks[taskKey]?.token == token else { return }
                    self.imageTasks.removeValue(forKey: taskKey)
                    guard self.allowImagePaths == allowPaths else { return }
                    switch result {
                    case .image(let image):
                        // Bounded: a long session of edited images must not grow forever.
                        if self.imageCache.count >= 64 { self.imageCache.removeAll() }
                        self.imageCache[key] = image
                        self.applyImage(image, raw: raw)
                    case .blocked:
                        self.applyMissingImage(raw: raw, blocked: true)
                    case .missing:
                        self.applyMissingImage(raw: raw, blocked: false)
                    }
                }
            }
            imageTasks[taskKey] = ImageTask(token: token, operation: operation)
            imageQueue.addOperation(operation)
        }
    }

    private func applyImage(_ image: NSImage, raw: String) {
        guard let storage = textStorage else { return }
        let top = topSourceLine()
        let full = NSRange(location: 0, length: storage.length)
        var invalidated = false
        storage.enumerateAttribute(.loomingsImageURL, in: full) { value, range, _ in
            guard value as? String == raw,
                  let attachment = storage.attribute(
                      .attachment,
                      at: range.location,
                      effectiveRange: nil
                  ) as? NSTextAttachment else {
                return
            }
            let maximum: CGFloat = 620
            let size = image.size
            let scale = size.width > maximum ? maximum / size.width : 1
            attachment.bounds = NSRect(
                x: 0,
                y: -4,
                width: size.width * scale,
                height: size.height * scale
            )
            attachment.image = image
            invalidated = true
        }
        if invalidated {
            layoutManager?.invalidateLayout(forCharacterRange: full, actualCharacterRange: nil)
            layoutManager?.invalidateDisplay(forCharacterRange: full)
            resizeToFit()
            restoreScroll(to: top)
            needsDisplay = true
        }
    }

    private func applyMissingImage(raw: String, blocked: Bool) {
        guard let storage = textStorage else { return }
        let top = topSourceLine()
        let full = NSRange(location: 0, length: storage.length)
        storage.enumerateAttribute(.loomingsImageURL, in: full) { value, range, _ in
            guard value as? String == raw,
                  let attachment = storage.attribute(
                      .attachment,
                      at: range.location,
                      effectiveRange: nil
                  ) as? NSTextAttachment else {
                return
            }
            let alt = storage.attribute(
                .loomingsImageAlt,
                at: range.location,
                effectiveRange: nil
            ) as? String ?? ""
            let label = alt.isEmpty ? (blocked ? "Remote image" : "Missing image") : alt
            let note = blocked ? "not loaded: remote images stay off" : "not found"
            let image = placeholderImage(
                symbol: blocked ? "network.slash" : "photo.badge.exclamationmark",
                label: label,
                note: note
            )
            image.accessibilityDescription = "\(label), \(note)"
            attachment.image = image
            attachment.bounds = NSRect(origin: NSPoint(x: 0, y: -6), size: image.size)
        }
        layoutManager?.invalidateDisplay(forCharacterRange: full)
        resizeToFit()
        restoreScroll(to: top)
        needsDisplay = true
    }

    /// A framed slip that names the image by its alt text, so a reader knows
    /// what is missing instead of seeing a lone glyph.
    private func placeholderImage(symbol: String, label: String, note: String) -> NSImage {
        let theme = placeholderTheme
        let size = theme.bodyFont.pointSize * 0.82
        let labelFont = NSFontManager.shared.convert(
            theme.bodyFont.withSize(size), toHaveTrait: .italicFontMask
        )
        let text = NSMutableAttributedString(string: label, attributes: [
            .font: labelFont, .foregroundColor: theme.textColor,
        ])
        text.append(NSAttributedString(string: "  \(note)", attributes: [
            .font: theme.bodyFont.withSize(size * 0.92), .foregroundColor: theme.secondaryTextColor,
        ]))
        let configuration = NSImage.SymbolConfiguration(pointSize: size, weight: .regular)
            .applying(.init(paletteColors: [theme.secondaryTextColor]))
        let glyph = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)?
            .withSymbolConfiguration(configuration)
        let glyphSize = glyph?.size ?? .zero
        let textSize = text.size()
        let padding = NSSize(width: 10, height: 6)
        let maxWidth = max(160, (textContainer?.size.width ?? 600) - 4)
        let width = min(maxWidth, padding.width * 3 + glyphSize.width + textSize.width)
        let height = max(glyphSize.height, textSize.height) + padding.height * 2
        let border = theme.borderColor
        let fill = theme.codeBackground
        return NSImage(size: NSSize(width: width.rounded(.up), height: height.rounded(.up)), flipped: false) { rect in
            let frame = NSBezierPath(roundedRect: rect.insetBy(dx: 0.5, dy: 0.5), xRadius: 3, yRadius: 3)
            fill.setFill()
            frame.fill()
            border.setStroke()
            frame.lineWidth = 1
            frame.stroke()
            glyph?.draw(at: NSPoint(x: padding.width, y: (rect.height - glyphSize.height) / 2),
                        from: .zero, operation: .sourceOver, fraction: 1)
            let textX = padding.width * 2 + glyphSize.width
            text.draw(with: NSRect(x: textX, y: (rect.height - textSize.height) / 2,
                                   width: rect.width - textX - padding.width, height: textSize.height),
                      options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
            return true
        }
    }

    // MARK: - Links

    func textView(
        _ textView: NSTextView,
        clickedOnLink link: Any,
        at charIndex: Int
    ) -> Bool {
        let url: URL?
        if let value = link as? URL {
            url = value
        } else if let value = link as? String {
            url = URL(string: value)
        } else {
            url = nil
        }
        guard let url else { return false }
        let scheme = url.scheme?.lowercased()
        if scheme == "http" || scheme == "https" || scheme == "mailto" {
            NSWorkspace.shared.open(url)
            return true
        }
        return false
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
