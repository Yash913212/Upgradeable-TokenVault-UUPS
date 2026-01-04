// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;


import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/utils/SafeERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/IERC20Upgradeable.sol";

import "./TokenVaultV1.sol";

/**
 * @title TokenVaultV2
 * @notice Adds yield accrual and deposit pause controls on top of V1 functionality.
 */
contract TokenVaultV2 is TokenVaultV1 {
    using SafeERC20Upgradeable for IERC20Upgradeable;
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    uint256 internal _yieldRate; // basis points per year
    mapping(address => uint256) internal _lastClaimed; // timestamp of last yield claim or balance action
    bool internal _depositsPaused;

    event YieldRateUpdated(uint256 yieldRate);
    event YieldClaimed(address indexed user, uint256 amount);
    event DepositsPaused(address indexed account);
    event DepositsUnpaused(address indexed account);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @notice Initialize new roles or parameters for V2 after upgrade.
     * @param pauser Address to be granted PAUSER_ROLE.
     * @custom:oz-upgrades-validate-as-initializer
     */
    function initializeV2(address pauser) external reinitializer(2) {
        require(pauser != address(0), "pauser required");
        __ReentrancyGuard_init();
        _grantRole(PAUSER_ROLE, pauser);
    }

    function setYieldRate(uint256 _yieldRate_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _yieldRate = _yieldRate_;
        emit YieldRateUpdated(_yieldRate_);
    }

    function getYieldRate() external view returns (uint256) {
        return _yieldRate;
    }

    function getUserYield(address user) external view returns (uint256) {
        return _pendingYield(user, block.timestamp);
    }

    function claimYield() public virtual nonReentrant returns (uint256) {
        uint256 yieldAmount = _claimYieldFor(_msgSender());
        emit YieldClaimed(_msgSender(), yieldAmount);
        return yieldAmount;
    }

    function pauseDeposits() external onlyRole(PAUSER_ROLE) {
        _depositsPaused = true;
        emit DepositsPaused(_msgSender());
    }

    function unpauseDeposits() external onlyRole(PAUSER_ROLE) {
        _depositsPaused = false;
        emit DepositsUnpaused(_msgSender());
    }

    function isDepositsPaused() external view returns (bool) {
        return _depositsPaused;
    }

    function deposit(uint256 amount) public override nonReentrant {
        require(!_depositsPaused, "deposits paused");
        _claimYieldFor(_msgSender());
        _processDeposit(_msgSender(), amount);
        _lastClaimed[_msgSender()] = block.timestamp;
    }

    function withdraw(uint256 amount) public virtual override nonReentrant {
        _claimYieldFor(_msgSender());
        super.withdraw(amount);
        _lastClaimed[_msgSender()] = block.timestamp;
    }

    function getImplementationVersion() external pure virtual override returns (string memory) {
        return "2.0.0";
    }

    function _claimYieldFor(address user) internal returns (uint256) {
        uint256 yieldAmount = _pendingYield(user, block.timestamp);
        if (yieldAmount > 0) {
            require(_token.balanceOf(address(this)) >= yieldAmount + _totalDeposits, "insufficient vault funds");
            _token.safeTransfer(user, yieldAmount);
        }
        _lastClaimed[user] = block.timestamp;
        return yieldAmount;
    }

    function _pendingYield(address user, uint256 timestamp) internal view returns (uint256) {
        uint256 last = _lastClaimed[user];
        if (last == 0 || _yieldRate == 0) {
            return 0;
        }
        uint256 timeElapsed = timestamp - last;
        uint256 balance = _balances[user];
        if (balance == 0) {
            return 0;
        }
        return (balance * _yieldRate * timeElapsed) / (365 days * 10_000);
    }

    function _processDeposit(address from, uint256 amount) internal virtual override {
        // If first interaction set initial last claim timestamp
        if (_lastClaimed[from] == 0) {
            _lastClaimed[from] = block.timestamp;
        }
        super._processDeposit(from, amount);
    }

    function _authorizeUpgrade(address newImplementation) internal virtual override(TokenVaultV1) onlyRole(UPGRADER_ROLE) {}

    uint256[42] private __gap;
}
