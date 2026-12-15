// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

contract Accord {
    enum AgreementStatus {
        Created,
        Accepted,
        Funded,
        Submitted,
        Disputed,
        Completed,
        Refunded,
        Cancelled,
        Split
    }

    struct Agreement {
        uint256 id;
        string title;
        address client;
        address provider;
        address arbiter;
        uint256 amount;
        bytes32 termsHash;
        bytes32 deliverableHash;
        uint256 deliveryDeadline;
        uint256 reviewDeadline;
        uint256 disputeDeadline;
        AgreementStatus status;
    }

    error EmptyTitle();
    error ZeroParticipant();
    error DuplicateParticipant();
    error ZeroAmount();
    error ZeroTermsHash();
    error DeliveryDeadlineReached();
    error AgreementNotFound();
    error OnlyProvider();
    error OnlyClient();
    error InvalidStatus();
    error TermsHashMismatch();

    event AgreementCreated(
        uint256 indexed id,
        address indexed client,
        address indexed provider,
        address arbiter
    );
    event AgreementAccepted(uint256 indexed id, address indexed provider);
    event AgreementCancelled(uint256 indexed id, address indexed client);

    uint256 public agreementCount;
    mapping(uint256 => Agreement) private agreements;

    function createAgreement(
        string calldata title,
        address provider,
        address arbiter,
        uint256 amount,
        bytes32 termsHash,
        uint256 deliveryDeadline
    ) external returns (uint256 id) {
        if (bytes(title).length == 0) revert EmptyTitle();
        if (provider == address(0) || arbiter == address(0)) revert ZeroParticipant();
        if (msg.sender == provider || msg.sender == arbiter || provider == arbiter) {
            revert DuplicateParticipant();
        }
        if (amount == 0) revert ZeroAmount();
        if (termsHash == bytes32(0)) revert ZeroTermsHash();
        if (block.timestamp >= deliveryDeadline) revert DeliveryDeadlineReached();

        id = ++agreementCount;
        agreements[id] = Agreement({
            id: id,
            title: title,
            client: msg.sender,
            provider: provider,
            arbiter: arbiter,
            amount: amount,
            termsHash: termsHash,
            deliverableHash: bytes32(0),
            deliveryDeadline: deliveryDeadline,
            reviewDeadline: 0,
            disputeDeadline: 0,
            status: AgreementStatus.Created
        });

        emit AgreementCreated(id, msg.sender, provider, arbiter);
    }

    function acceptAgreement(uint256 id, bytes32 expectedTermsHash) external {
        Agreement storage agreement = requireAgreement(id);
        if (msg.sender != agreement.provider) revert OnlyProvider();
        if (agreement.status != AgreementStatus.Created) revert InvalidStatus();
        if (block.timestamp >= agreement.deliveryDeadline) revert DeliveryDeadlineReached();
        if (expectedTermsHash != agreement.termsHash) revert TermsHashMismatch();

        agreement.status = AgreementStatus.Accepted;
        emit AgreementAccepted(id, msg.sender);
    }

    function cancelAgreement(uint256 id) external {
        Agreement storage agreement = requireAgreement(id);
        if (msg.sender != agreement.client) revert OnlyClient();
        if (
            agreement.status != AgreementStatus.Created &&
            agreement.status != AgreementStatus.Accepted
        ) revert InvalidStatus();

        agreement.status = AgreementStatus.Cancelled;
        emit AgreementCancelled(id, msg.sender);
    }

    function getAgreement(uint256 id) external view returns (Agreement memory) {
        return requireAgreement(id);
    }

    function requireAgreement(uint256 id) private view returns (Agreement storage agreement) {
        agreement = agreements[id];
        if (agreement.id == 0) revert AgreementNotFound();
    }
}
