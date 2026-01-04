require("dotenv").config();
require("@nomicfoundation/hardhat-toolbox");
require("@openzeppelin/hardhat-upgrades");

const { PRIVATE_KEY, RPC_URL } = process.env;
const validPrivateKey =
    PRIVATE_KEY && PRIVATE_KEY.startsWith("0x") && PRIVATE_KEY.length === 66 && !PRIVATE_KEY.includes("your");

const networks = {
    hardhat: {},
    local: {
        url: "http://127.0.0.1:8545"
    }
};

if (validPrivateKey && RPC_URL) {
    networks.mainnet = {
        url: RPC_URL,
        accounts: [PRIVATE_KEY]
    };
}

module.exports = {
    solidity: {
        version: "0.8.23",
        settings: {
            optimizer: { enabled: true, runs: 200 }
        }
    },
    networks,
    mocha: {
        timeout: 200000
    }
};