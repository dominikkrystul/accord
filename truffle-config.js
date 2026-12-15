module.exports = {
  networks: {
    development: {
      host: "127.0.0.1",
      port: 8545,
      network_id: 1337,
    },
  },
  compilers: {
    solc: {
      version: require.resolve("solc/soljson.js"),
      settings: { evmVersion: "shanghai" },
    },
  },
};
