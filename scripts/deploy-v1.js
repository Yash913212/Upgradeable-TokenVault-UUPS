const { ethers, upgrades } = require("hardhat");

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying with:", deployer.address);

    let tokenAddress = process.env.TOKEN_ADDRESS;
    if (!tokenAddress) {
        const Mock = await ethers.getContractFactory("MockERC20");
        const mock = await Mock.deploy("Mock", "MCK", ethers.utils.parseEther("1000000"));
        tokenAddress = mock.address;
        console.log("Deployed MockERC20 at", tokenAddress);
    }

    const depositFeeBps = Number(process.env.DEPOSIT_FEE || 0);
    const Vault = await ethers.getContractFactory("TokenVaultV1");
    const vault = await upgrades.deployProxy(Vault, [tokenAddress, deployer.address, depositFeeBps], {
        kind: "uups"
    });
    await vault.deployed();
    console.log("TokenVaultV1 proxy deployed at", vault.address);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});