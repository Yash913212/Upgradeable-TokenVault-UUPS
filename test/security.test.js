const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("Security", function() {
    let owner, attacker;

    beforeEach(async() => {
        [owner, attacker] = await ethers.getSigners();
    });

    it("should prevent direct initialization of implementation contracts", async() => {
        const Mock = await ethers.getContractFactory("MockERC20");
        const token = await Mock.deploy("Mock", "MCK", 0);

        const Impl = await ethers.getContractFactory("TokenVaultV1");
        const impl = await Impl.deploy();
        await expect(impl.initialize(token.address, owner.address, 0)).to.be.reverted;
    });

    it("should prevent unauthorized upgrades", async() => {
        const Mock = await ethers.getContractFactory("MockERC20");
        const token = await Mock.deploy("Mock", "MCK", 0);

        const VaultV1 = await ethers.getContractFactory("TokenVaultV1");
        const proxy = await upgrades.deployProxy(VaultV1, [token.address, owner.address, 0], { kind: "uups" });

        const VaultV2 = await ethers.getContractFactory("TokenVaultV2");
        await expect(upgrades.upgradeProxy(proxy.address, VaultV2.connect(attacker))).to.be.reverted;
    });

    it("should use storage gaps for future upgrades", async() => {
        const Mock = await ethers.getContractFactory("MockERC20");
        const token = await Mock.deploy("Mock", "MCK", ethers.utils.parseEther("1000"));

        const VaultV1 = await ethers.getContractFactory("TokenVaultV1");
        let proxy = await upgrades.deployProxy(VaultV1, [token.address, owner.address, 0], { kind: "uups" });
        await token.approve(proxy.address, ethers.utils.parseEther("100"));
        await proxy.deposit(ethers.utils.parseEther("100"));

        const VaultV2 = await ethers.getContractFactory("TokenVaultV2");
        proxy = await upgrades.upgradeProxy(proxy.address, VaultV2);
        await proxy.initializeV2(owner.address);
        await proxy.setYieldRate(200);

        const VaultV3 = await ethers.getContractFactory("TokenVaultV3");
        proxy = await upgrades.upgradeProxy(proxy.address, VaultV3);
        await proxy.initializeV3(0);

        expect(await proxy.balanceOf(owner.address)).to.equal(ethers.utils.parseEther("100"));
        expect(await proxy.totalDeposits()).to.equal(ethers.utils.parseEther("100"));
        expect(await proxy.getYieldRate()).to.equal(200);
    });

    it("should not have storage layout collisions across versions", async() => {
        const Mock = await ethers.getContractFactory("MockERC20");
        const token = await Mock.deploy("Mock", "MCK", ethers.utils.parseEther("2000"));

        const VaultV1 = await ethers.getContractFactory("TokenVaultV1");
        let proxy = await upgrades.deployProxy(VaultV1, [token.address, owner.address, 0], { kind: "uups" });
        await token.approve(proxy.address, ethers.utils.parseEther("500"));
        await proxy.deposit(ethers.utils.parseEther("500"));

        const VaultV2 = await ethers.getContractFactory("TokenVaultV2");
        proxy = await upgrades.upgradeProxy(proxy.address, VaultV2);
        await proxy.initializeV2(owner.address);
        await proxy.setYieldRate(300);

        const VaultV3 = await ethers.getContractFactory("TokenVaultV3");
        proxy = await upgrades.upgradeProxy(proxy.address, VaultV3);
        await proxy.initializeV3(1800);

        await proxy.requestWithdrawal(ethers.utils.parseEther("100"));
        await ethers.provider.send("evm_increaseTime", [1800]);
        await ethers.provider.send("evm_mine", []);
        await proxy.executeWithdrawal();

        expect(await proxy.balanceOf(owner.address)).to.equal(ethers.utils.parseEther("400"));
        expect(await proxy.getYieldRate()).to.equal(300);
        expect(await proxy.getWithdrawalDelay()).to.equal(1800);
    });

    it("should prevent function selector clashing", async() => {
        const VaultV3 = await ethers.getContractFactory("TokenVaultV3");
        const selectors = VaultV3.interface.fragments
            .filter((f) => f.type === "function")
            .map((f) => VaultV3.interface.getSighash(f));
        const unique = new Set(selectors);
        expect(unique.size).to.equal(selectors.length);
    });
});