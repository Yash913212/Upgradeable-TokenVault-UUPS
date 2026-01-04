// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import "@openzeppelin/contracts-upgradeable/token/ERC20/utils/SafeERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/IERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/security/ReentrancyGuardUpgradeable.sol";

/**
 * @title TokenVaultV1
 * @notice Upgradeable token vault supporting deposits and withdrawals with configurable deposit fee.
 */
contract TokenVaultV1 is Initializable, AccessControlUpgradeable, UUPSUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20Upgradeable for IERC20Upgradeable;

    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");

    IERC20Upgradeable internal _token;
    uint256 internal _depositFee; // basis points
    mapping(address => uint256) internal _balances;
    uint256 internal _totalDeposits;

    event Deposited(address indexed user, uint256 amount, uint256 fee);
    event Withdrawn(address indexed user, uint256 amount);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @notice Initializes the vault with token, admin and deposit fee.
     * @param token_ The ERC20 token accepted by the vault.
     * @param admin_ Address to receive admin and upgrader roles.
     * @param depositFee_ Deposit fee in basis points (1% = 100 bps).
     */
    function initialize(address token_, address admin_, uint256 depositFee_) external initializer {
        require(token_ != address(0), "token required");
        require(admin_ != address(0), "admin required");
        require(depositFee_ <= 10_000, "fee too high");

        __AccessControl_init();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();

        _token = IERC20Upgradeable(token_);
        _depositFee = depositFee_;

        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(UPGRADER_ROLE, admin_);
    }

    function deposit(uint256 amount) public virtual nonReentrant {
        _processDeposit(_msgSender(), amount);
    }

    function withdraw(uint256 amount) public virtual nonReentrant {
        require(amount > 0, "amount=0");
        uint256 userBalance = _balances[_msgSender()];
        require(amount <= userBalance, "insufficient balance");

        _balances[_msgSender()] = userBalance - amount;
        _totalDeposits -= amount;

        _token.safeTransfer(_msgSender(), amount);
        emit Withdrawn(_msgSender(), amount);
    }

    function balanceOf(address user) external view returns (uint256) {
        return _balances[user];
    }

    function totalDeposits() external view returns (uint256) {
        return _totalDeposits;
    }

    function getDepositFee() external view returns (uint256) {
        return _depositFee;
    }

    function getImplementationVersion() external pure virtual returns (string memory) {
        return "1.0.0";
    }

    function _processDeposit(address from, uint256 amount) internal virtual {
        require(amount > 0, "amount=0");

        _token.safeTransferFrom(from, address(this), amount);

        uint256 fee = (amount * _depositFee) / 10_000;
        uint256 credited = amount - fee;

        _balances[from] += credited;
        _totalDeposits += credited;

        emit Deposited(from, credited, fee);
    }

    function _authorizeUpgrade(address newImplementation) internal virtual override onlyRole(UPGRADER_ROLE) {}

    uint256[45] private __gap;
}
