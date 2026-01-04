const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("Upgrade V1 to V2", function() {
    let token, vault, owner, user, other;
    const depositFee = 0;

    beforeEach(async() => {
        [owner, user, other] = await ethers.getSigners();
        const Mock = await ethers.getContractFactory("MockERC20");
        token = await Mock.deploy("Mock", "MCK", ethers.utils.parseEther("1000000"));

        const VaultV1 = await ethers.getContractFactory("TokenVaultV1");
        vault = await upgrades.deployProxy(VaultV1, [token.address, owner.address, depositFee], { kind: "uups" });

        await token.connect(owner).transfer(user.address, ethers.utils.parseEther("1000"));
        await token.connect(user).approve(vault.address, ethers.utils.parseEther("1000"));
        await vault.connect(user).deposit(ethers.utils.parseEther("500"));
    });

    async function upgradeToV2() {
        const VaultV2 = await ethers.getContractFactory("TokenVaultV2");
        vault = await upgrades.upgradeProxy(vault.address, VaultV2);
        await vault.initializeV2(owner.address);
        return vault;
    }

    it("should preserve user balances after upgrade", async() => {
        await upgradeToV2();
        const balance = await vault.balanceOf(user.address);
        expect(balance).to.equal(ethers.utils.parseEther("500"));
    });

    it("should preserve total deposits after upgrade", async() => {
        await upgradeToV2();
        expect(await vault.totalDeposits()).to.equal(ethers.utils.parseEther("500"));
    });

    it("should maintain admin access control after upgrade", async() => {
        await upgradeToV2();
        const adminRole = await vault.DEFAULT_ADMIN_ROLE();
        expect(await vault.hasRole(adminRole, owner.address)).to.equal(true);
    });

    it("should allow setting yield rate in V2", async() => {
        await upgradeToV2();
        await vault.connect(owner).setYieldRate(500);
        expect(await vault.getYieldRate()).to.equal(500);
    });

    it("should calculate yield correctly", async() => {
        await upgradeToV2();
        await vault.connect(owner).setYieldRate(500); // 5% APR

        // fund vault for yield payments
        await token.connect(owner).transfer(vault.address, ethers.utils.parseEther("100"));

        // Make a deposit after upgrade to set _lastClaimed timestamp
        await token.connect(owner).transfer(user.address, ethers.utils.parseEther("10"));
        await token.connect(user).approve(vault.address, ethers.utils.parseEther("10"));
        await vault.connect(user).deposit(ethers.utils.parseEther("10"));

        await ethers.provider.send("evm_increaseTime", [365 * 24 * 60 * 60]);
        await ethers.provider.send("evm_mine", []);

        const balance = await vault.balanceOf(user.address);
        const expected = balance.mul(500).mul(365 * 24 * 60 * 60).div(365 * 24 * 60 * 60).div(10000);
        const yieldClaimed = await vault.connect(user).callStatic.claimYield();
        expect(yieldClaimed).to.be.closeTo(expected, ethers.utils.parseEther("0.01"));
    });

    it("should prevent non-admin from setting yield rate", async() => {
        await upgradeToV2();
        await expect(vault.connect(other).setYieldRate(100)).to.be.reverted;
    });

    it("should allow pausing deposits in V2", async() => {
        await upgradeToV2();
        await vault.connect(owner).pauseDeposits();
        await expect(vault.connect(user).deposit(ethers.utils.parseEther("1"))).to.be.revertedWith("deposits paused");
        await vault.connect(owner).unpauseDeposits();
        await vault.connect(user).deposit(ethers.utils.parseEther("1"));
    });
});