// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title VannDiamondBaseRelics
/// @author Vann Family Ventures LLC — VannDiamond Base Studios
/// @notice Hardened, self-contained ERC-721 + ERC-2981 + RWA+ Provenance + 3x7s Trilogy smart contract for Base Mainnet (Chain ID 8453).
/// @dev Zero external import dependencies for single-file BaseScan verification. Implements Ownable2Step, Pausable, ReentrancyGuard, CEI, and strict royalty caps.

interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}

interface IERC721 is IERC165 {
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    function balanceOf(address owner) external view returns (uint256 balance);
    function ownerOf(uint256 tokenId) external view returns (address owner);
    function safeTransferFrom(address from, address to, uint256 tokenId, bytes calldata data) external;
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
    function transferFrom(address from, address to, uint256 tokenId) external;
    function approve(address to, uint256 tokenId) external;
    function setApprovalForAll(address operator, bool approved) external;
    function getApproved(uint256 tokenId) external view returns (address operator);
    function isApprovedForAll(address owner, address operator) external view returns (bool);
}

interface IERC721Metadata is IERC721 {
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function tokenURI(uint256 tokenId) external view returns (string memory);
}

interface IERC721Receiver {
    function onERC721Received(
        address operator,
        address from,
        uint256 tokenId,
        bytes calldata data
    ) external returns (bytes4);
}

interface IERC2981 is IERC165 {
    function royaltyInfo(
        uint256 tokenId,
        uint256 salePrice
    ) external view returns (address receiver, uint256 royaltyAmount);
}

contract VannDiamondBaseRelics is IERC721Metadata, IERC2981 {
    // -------------------------------------------------------------------------
    // Custom Errors
    // -------------------------------------------------------------------------
    error ZeroAddress();
    error NotOwner();
    error NotPendingOwner();
    error ContractPaused();
    error ReentrancyDetected();
    error MaxSupplyInvalid();
    error MaxSupplyReached();
    error RoyaltyFeeTooHigh(uint96 feeBps);
    error EmptyTokenURI();
    error NonexistentToken(uint256 tokenId);
    error NotAuthorized(address caller, uint256 tokenId);
    error InvalidOwner(address expected, address actual);
    error ApproveToCurrentOwner();
    error UnsafeRecipient(address to);
    error PublicMintClosed();
    error IncorrectPayment(uint256 sent, uint256 required);
    error NothingToWithdraw();
    error WithdrawFailed();
    error DirectEthNotAccepted();
    error MetadataFrozen();

    // -------------------------------------------------------------------------
    // Asset Classification (Single 7s NFT | 3x7s Trilogy | Base RWA+ Diamond)
    // -------------------------------------------------------------------------
    enum AssetKind {
        Single7sNft,
        Trilogy3x7s,
        BaseRwaDiamond
    }

    // -------------------------------------------------------------------------
    // Constants & Immutables
    // -------------------------------------------------------------------------
    uint96 public constant MAX_ROYALTY_BPS = 1000; // Hard cap: 10.00%
    uint96 private constant BPS_DENOMINATOR = 10_000;
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    uint256 public immutable maxSupply;

    // -------------------------------------------------------------------------
    // State Variables
    // -------------------------------------------------------------------------
    string private _name;
    string private _symbol;
    string private _contractURI;

    address private _owner;
    address private _pendingOwner;
    bool public paused;
    bool public publicMintEnabled;
    bool public metadataPermanentlyFrozen;

    uint256 private _reentrancyStatus;
    uint256 private _nextTokenId;
    uint256 private _totalMinted;
    uint256 public floorPriceWei;

    address private _royaltyReceiver;
    uint96 private _royaltyBps;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;
    mapping(uint256 => string) private _tokenURIs;
    mapping(uint256 => bytes32) public rwaVaultProofHash;
    mapping(uint256 => AssetKind) public tokenAssetKind;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------
    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event PausedStateChanged(bool isPaused);
    event PublicMintStateChanged(bool isEnabled);
    event FloorPriceUpdated(uint256 previousFloorWei, uint256 newFloorWei);
    event RoyaltyUpdated(address indexed receiver, uint96 feeBps);
    event ContractURIUpdated(string newContractURI);
    event MetadataFrozenForever();
    event RelicMinted(
        uint256 indexed tokenId,
        address indexed recipient,
        AssetKind indexed assetKind,
        bytes32 rwaVaultHash,
        string tokenURI
    );
    event TreasuryWithdrawn(address indexed recipient, uint256 amountWei);

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------
    modifier onlyOwner() {
        if (msg.sender != _owner) revert NotOwner();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert ContractPaused();
        _;
    }

    modifier nonReentrant() {
        if (_reentrancyStatus == ENTERED) revert ReentrancyDetected();
        _reentrancyStatus = ENTERED;
        _;
        _reentrancyStatus = NOT_ENTERED;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------
    /// @param name_ Collection name (e.g. "VannDiamond XJ Base Relics")
    /// @param symbol_ Collection ticker (e.g. "VXJR")
    /// @param royaltyReceiver_ Creator treasury receiving ERC-2981 royalties
    /// @param royaltyBps_ Royalty in basis points (500 = 5.00%, max 1000 = 10.00%)
    /// @param maxSupply_ Immutable maximum edition cap (1..100,000)
    /// @param initialFloorWei_ Initial collection floor / public mint price in wei
    /// @param initialContractURI_ OpenSea collection-level metadata URI (ipfs://... or https://...)
    constructor(
        string memory name_,
        string memory symbol_,
        address royaltyReceiver_,
        uint96 royaltyBps_,
        uint256 maxSupply_,
        uint256 initialFloorWei_,
        string memory initialContractURI_
    ) {
        if (royaltyReceiver_ == address(0)) revert ZeroAddress();
        if (royaltyBps_ > MAX_ROYALTY_BPS) revert RoyaltyFeeTooHigh(royaltyBps_);
        if (maxSupply_ == 0 || maxSupply_ > 100_000) revert MaxSupplyInvalid();

        _name = name_;
        _symbol = symbol_;
        _contractURI = initialContractURI_;
        _owner = msg.sender;
        _royaltyReceiver = royaltyReceiver_;
        _royaltyBps = royaltyBps_;
        maxSupply = maxSupply_;
        floorPriceWei = initialFloorWei_;
        _reentrancyStatus = NOT_ENTERED;
        _nextTokenId = 1;

        emit OwnershipTransferred(address(0), msg.sender);
        emit RoyaltyUpdated(royaltyReceiver_, royaltyBps_);
        emit FloorPriceUpdated(0, initialFloorWei_);
    }

    // -------------------------------------------------------------------------
    // Ownable2Step Administration
    // -------------------------------------------------------------------------
    function owner() public view returns (address) {
        return _owner;
    }

    function pendingOwner() public view returns (address) {
        return _pendingOwner;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        _pendingOwner = newOwner;
        emit OwnershipTransferStarted(_owner, newOwner);
    }

    function acceptOwnership() external {
        if (msg.sender != _pendingOwner) revert NotPendingOwner();
        address prev = _owner;
        _owner = _pendingOwner;
        _pendingOwner = address(0);
        emit OwnershipTransferred(prev, _owner);
    }

    // -------------------------------------------------------------------------
    // Studio Minting (Creator-Owned & Optional Public Mint)
    // -------------------------------------------------------------------------
    /// @notice Owner mint for Base RWA+ Diamonds, 3x7s Trilogies, or Single 7s NFTs.
    function mintRelic(
        address to,
        string calldata uri,
        bytes32 vaultProofHash,
        AssetKind assetKind
    ) external onlyOwner whenNotPaused nonReentrant returns (uint256 tokenId) {
        tokenId = _mintInternal(to, uri, vaultProofHash, assetKind);
    }

    /// @notice Optional public collector mint priced strictly at `floorPriceWei`.
    function publicMint(
        string calldata uri,
        AssetKind assetKind
    ) external payable whenNotPaused nonReentrant returns (uint256 tokenId) {
        if (!publicMintEnabled) revert PublicMintClosed();
        if (msg.value != floorPriceWei) revert IncorrectPayment(msg.value, floorPriceWei);
        tokenId = _mintInternal(msg.sender, uri, bytes32(0), assetKind);
    }

    function totalSupply() external view returns (uint256) {
        return _totalMinted;
    }

    // -------------------------------------------------------------------------
    // Floor, Royalties, Pause & Treasury Controls
    // -------------------------------------------------------------------------
    function setFloorPrice(uint256 newFloorWei) external onlyOwner {
        uint256 prev = floorPriceWei;
        floorPriceWei = newFloorWei;
        emit FloorPriceUpdated(prev, newFloorWei);
    }

    function setPublicMintEnabled(bool enabled) external onlyOwner {
        publicMintEnabled = enabled;
        emit PublicMintStateChanged(enabled);
    }

    function setPaused(bool shouldPause) external onlyOwner {
        paused = shouldPause;
        emit PausedStateChanged(shouldPause);
    }

    function setDefaultRoyalty(address receiver, uint96 feeBps) external onlyOwner {
        if (receiver == address(0)) revert ZeroAddress();
        if (feeBps > MAX_ROYALTY_BPS) revert RoyaltyFeeTooHigh(feeBps);
        _royaltyReceiver = receiver;
        _royaltyBps = feeBps;
        emit RoyaltyUpdated(receiver, feeBps);
    }

    function contractURI() external view returns (string memory) {
        return _contractURI;
    }

    function setContractURI(string calldata newContractURI) external onlyOwner {
        if (metadataPermanentlyFrozen) revert MetadataFrozen();
        _contractURI = newContractURI;
        emit ContractURIUpdated(newContractURI);
    }

    function freezeMetadataForever() external onlyOwner {
        metadataPermanentlyFrozen = true;
        emit MetadataFrozenForever();
    }

    /// @notice Withdraws accumulated mint proceeds using CEI + ReentrancyGuard.
    function withdraw(address payable recipient) external onlyOwner nonReentrant {
        if (recipient == address(0)) revert ZeroAddress();
        uint256 bal = address(this).balance;
        if (bal == 0) revert NothingToWithdraw();

        emit TreasuryWithdrawn(recipient, bal);
        (bool ok, ) = recipient.call{value: bal}("");
        if (!ok) revert WithdrawFailed();
    }

    // -------------------------------------------------------------------------
    // ERC-2981 Royalty Standard
    // -------------------------------------------------------------------------
    function royaltyInfo(
        uint256 tokenId,
        uint256 salePrice
    ) external view override returns (address receiver, uint256 royaltyAmount) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken(tokenId);
        receiver = _royaltyReceiver;
        royaltyAmount = (salePrice * _royaltyBps) / BPS_DENOMINATOR;
    }

    // -------------------------------------------------------------------------
    // ERC-721 Metadata & Core Standard
    // -------------------------------------------------------------------------
    function name() external view override returns (string memory) {
        return _name;
    }

    function symbol() external view override returns (string memory) {
        return _symbol;
    }

    function tokenURI(uint256 tokenId) external view override returns (string memory) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken(tokenId);
        return _tokenURIs[tokenId];
    }

    function balanceOf(address account) public view override returns (uint256) {
        if (account == address(0)) revert ZeroAddress();
        return _balances[account];
    }

    function ownerOf(uint256 tokenId) public view override returns (address) {
        address tokenOwner = _owners[tokenId];
        if (tokenOwner == address(0)) revert NonexistentToken(tokenId);
        return tokenOwner;
    }

    function approve(address to, uint256 tokenId) external override whenNotPaused {
        address tokenOwner = ownerOf(tokenId);
        if (to == tokenOwner) revert ApproveToCurrentOwner();
        if (msg.sender != tokenOwner && !_operatorApprovals[tokenOwner][msg.sender]) {
            revert NotAuthorized(msg.sender, tokenId);
        }
        _tokenApprovals[tokenId] = to;
        emit Approval(tokenOwner, to, tokenId);
    }

    function getApproved(uint256 tokenId) public view override returns (address) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken(tokenId);
        return _tokenApprovals[tokenId];
    }

    function setApprovalForAll(address operator, bool approved) external override whenNotPaused {
        if (operator == address(0) || operator == msg.sender) revert ZeroAddress();
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function isApprovedForAll(address account, address operator) public view override returns (bool) {
        return _operatorApprovals[account][operator];
    }

    function transferFrom(address from, address to, uint256 tokenId) public override whenNotPaused {
        if (!_isApprovedOrOwner(msg.sender, tokenId)) {
            revert NotAuthorized(msg.sender, tokenId);
        }
        _transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external override {
        safeTransferFrom(from, to, tokenId, "");
    }

    function safeTransferFrom(
        address from,
        address to,
        uint256 tokenId,
        bytes memory data
    ) public override whenNotPaused {
        if (!_isApprovedOrOwner(msg.sender, tokenId)) {
            revert NotAuthorized(msg.sender, tokenId);
        }
        _transfer(from, to, tokenId);
        if (!_checkOnERC721Received(from, to, tokenId, data)) {
            revert UnsafeRecipient(to);
        }
    }

    // -------------------------------------------------------------------------
    // ERC-165 Interface Introspection
    // -------------------------------------------------------------------------
    function supportsInterface(bytes4 interfaceId) external pure override returns (bool) {
        return
            interfaceId == type(IERC165).interfaceId ||
            interfaceId == type(IERC721).interfaceId ||
            interfaceId == type(IERC721Metadata).interfaceId ||
            interfaceId == type(IERC2981).interfaceId;
    }

    // -------------------------------------------------------------------------
    // Reject Accidental Plain ETH Transfers
    // -------------------------------------------------------------------------
    receive() external payable {
        revert DirectEthNotAccepted();
    }

    fallback() external payable {
        revert DirectEthNotAccepted();
    }

    // -------------------------------------------------------------------------
    // Internal Helpers (Strict Checks-Effects-Interactions)
    // -------------------------------------------------------------------------
    function _mintInternal(
        address to,
        string calldata uri,
        bytes32 vaultProofHash,
        AssetKind assetKind
    ) internal returns (uint256 tokenId) {
        if (to == address(0)) revert ZeroAddress();
        if (bytes(uri).length == 0) revert EmptyTokenURI();
        if (_totalMinted >= maxSupply) revert MaxSupplyReached();

        tokenId = _nextTokenId;
        unchecked {
            _nextTokenId = tokenId + 1;
            _totalMinted += 1;
            _balances[to] += 1;
        }
        _owners[tokenId] = to;
        _tokenURIs[tokenId] = uri;
        rwaVaultProofHash[tokenId] = vaultProofHash;
        tokenAssetKind[tokenId] = assetKind;

        emit Transfer(address(0), to, tokenId);
        emit RelicMinted(tokenId, to, assetKind, vaultProofHash, uri);

        if (!_checkOnERC721Received(address(0), to, tokenId, "")) {
            revert UnsafeRecipient(to);
        }
    }

    function _transfer(address from, address to, uint256 tokenId) internal {
        address currentOwner = ownerOf(tokenId);
        if (currentOwner != from) revert InvalidOwner(from, currentOwner);
        if (to == address(0)) revert ZeroAddress();

        delete _tokenApprovals[tokenId];
        unchecked {
            _balances[from] -= 1;
            _balances[to] += 1;
        }
        _owners[tokenId] = to;

        emit Transfer(from, to, tokenId);
    }

    function _isApprovedOrOwner(address spender, uint256 tokenId) internal view returns (bool) {
        address tokenOwner = ownerOf(tokenId);
        return
            spender == tokenOwner ||
            _tokenApprovals[tokenId] == spender ||
            _operatorApprovals[tokenOwner][spender];
    }

    function _checkOnERC721Received(
        address from,
        address to,
        uint256 tokenId,
        bytes memory data
    ) private returns (bool) {
        if (to.code.length == 0) return true;
        try IERC721Receiver(to).onERC721Received(msg.sender, from, tokenId, data) returns (
            bytes4 retval
        ) {
            return retval == IERC721Receiver.onERC721Received.selector;
        } catch {
            return false;
        }
    }
}
