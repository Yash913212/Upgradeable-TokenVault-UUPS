// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import "@openzeppelin/contracts-upgradeable/token/ERC20/utils/SafeERC20Upgradeable.sol";
import "./TokenVaultV2.sol";

/**
 * @title TokenVaultV3
 * @notice Adds withdrawal delay workflow and emergency withdrawal mechanism.
 */
contract TokenVaultV3 is TokenVaultV2 {
    using SafeERC20Upgradeable for IERC20Upgradeable;
    struct WithdrawalRequest {
        uint256 amount;
        uint256 requestTime;
    }

    uint256 internal _withdrawalDelay;
    mapping(address => WithdrawalRequest) internal _withdrawalRequests;

    event WithdrawalDelayUpdated(uint256 delaySeconds);
    event WithdrawalRequested(address indexed user, uint256 amount, uint256 availableAt);
    event WithdrawalExecuted(address indexed user, uint256 amount);
    event EmergencyWithdrawal(address indexed user, uint256 amount);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @notice Optional initializer for V3 to configure delay immediately after upgrade.
     * @param delaySeconds Initial withdrawal delay in seconds.
     * @custom:oz-upgrades-validate-as-initializer
     */
    function initializeV3(uint256 delaySeconds) external reinitializer(3) {
        __ReentrancyGuard_init();
        _withdrawalDelay = delaySeconds;
        emit WithdrawalDelayUpdated(delaySeconds);
    }

    function setWithdrawalDelay(uint256 _delaySeconds) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _withdrawalDelay = _delaySeconds;
        emit WithdrawalDelayUpdated(_delaySeconds);
    }

    function getWithdrawalDelay() external view returns (uint256) {
        return _withdrawalDelay;
    }

    function requestWithdrawal(uint256 amount) external {
        require(amount > 0, "amount=0");
        require(amount <= _balances[_msgSender()], "insufficient balance");

        _withdrawalRequests[_msgSender()] = WithdrawalRequest({
            amount: amount,
            requestTime: block.timestamp
        });

        emit WithdrawalRequested(_msgSender(), amount, block.timestamp + _withdrawalDelay);
    }

    function executeWithdrawal() external nonReentrant returns (uint256) {
        uint256 amount = _executeWithdrawal(_msgSender());
        return amount;
    }

    function emergencyWithdraw() external nonReentrant returns (uint256) {
        _claimYieldFor(_msgSender());
        uint256 balance = _balances[_msgSender()];
        require(balance > 0, "nothing to withdraw");

        _balances[_msgSender()] = 0;
        _totalDeposits -= balance;
        delete _withdrawalRequests[_msgSender()];

        _token.safeTransfer(_msgSender(), balance);
        emit EmergencyWithdrawal(_msgSender(), balance);
        return balance;
    }

    function getWithdrawalRequest(address user) external view returns (uint256 amount, uint256 requestTime) {
        WithdrawalRequest memory req = _withdrawalRequests[user];
        return (req.amount, req.requestTime);
    }

    function withdraw(uint256 amount) public override nonReentrant {
        if (_withdrawalDelay == 0) {
            super.withdraw(amount);
        } else {
            revert("use executeWithdrawal");
        }
    }

    function getImplementationVersion() external pure override returns (string memory) {
        return "3.0.0";
    }

    function _executeWithdrawal(address user) internal returns (uint256) {
        WithdrawalRequest memory req = _withdrawalRequests[user];
        require(req.amount > 0, "no request");
        require(block.timestamp >= req.requestTime + _withdrawalDelay, "delay not passed");

        _claimYieldFor(user);

        uint256 userBalance = _balances[user];
        require(req.amount <= userBalance, "insufficient balance");

        _balances[user] = userBalance - req.amount;
        _totalDeposits -= req.amount;
        delete _withdrawalRequests[user];

        _token.safeTransfer(user, req.amount);
        emit WithdrawalExecuted(user, req.amount);
        return req.amount;
    }

    function _authorizeUpgrade(address newImplementation) internal override(TokenVaultV2) onlyRole(UPGRADER_ROLE) {}

    uint256[40] private __gap;
}
