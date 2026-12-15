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

    struct RecipientBalance {
        uint256 claimable;
        uint256 withdrawn;
    }

    struct Escrow {
        uint256 deposited;
        uint256 locked;
        mapping(address => RecipientBalance) recipients;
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
    error InvalidFundingAmount();
    error ZeroDeliverableHash();

    event AgreementCreated(
        uint256 indexed id,
        address indexed client,
        address indexed provider,
        address arbiter
    );
    event AgreementAccepted(uint256 indexed id, address indexed provider);
    event AgreementCancelled(uint256 indexed id, address indexed client);
    event AgreementFunded(uint256 indexed id, address indexed client, uint256 amount);
    event DeliverableSubmitted(uint256 indexed id, bytes32 deliverableHash, uint256 reviewDeadline);

    uint256 private constant REVIEW_PERIOD = 48 hours;
    uint256 public agreementCount;
    uint256 public totalOutstandingLiabilities;
    mapping(uint256 => Agreement) private agreements;
    mapping(uint256 => Escrow) private escrows;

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

    function fundAgreement(uint256 agreementId) external payable {
        Agreement storage agreement = requireAgreement(agreementId);
        if (msg.sender != agreement.client) revert OnlyClient();
        if (agreement.status != AgreementStatus.Accepted) revert InvalidStatus();
        if (block.timestamp >= agreement.deliveryDeadline) revert DeliveryDeadlineReached();
        if (msg.value != agreement.amount) revert InvalidFundingAmount();

        Escrow storage escrow = escrows[agreementId];
        escrow.deposited = msg.value;
        escrow.locked = msg.value;
        totalOutstandingLiabilities += msg.value;
        agreement.status = AgreementStatus.Funded;

        emit AgreementFunded(agreementId, msg.sender, msg.value);
    }

    function submitDeliverable(uint256 agreementId, bytes32 deliverableHash) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (msg.sender != agreement.provider) revert OnlyProvider();
        if (agreement.status != AgreementStatus.Funded) revert InvalidStatus();
        if (block.timestamp >= agreement.deliveryDeadline) revert DeliveryDeadlineReached();
        if (deliverableHash == bytes32(0)) revert ZeroDeliverableHash();

        uint256 reviewDeadline = block.timestamp + REVIEW_PERIOD;
        agreement.deliverableHash = deliverableHash;
        agreement.reviewDeadline = reviewDeadline;
        agreement.status = AgreementStatus.Submitted;

        emit DeliverableSubmitted(agreementId, deliverableHash, reviewDeadline);
    }

    function getAgreement(uint256 id) external view returns (Agreement memory) {
        return requireAgreement(id);
    }

    function getEscrow(uint256 agreementId) external view returns (uint256 deposited, uint256 locked) {
        requireAgreement(agreementId);
        Escrow storage escrow = escrows[agreementId];
        return (escrow.deposited, escrow.locked);
    }

    function getRecipientBalance(
        uint256 agreementId,
        address recipient
    ) external view returns (uint256 claimable, uint256 withdrawn) {
        requireAgreement(agreementId);
        RecipientBalance storage balance = escrows[agreementId].recipients[recipient];
        return (balance.claimable, balance.withdrawn);
    }

    function requireAgreement(uint256 id) private view returns (Agreement storage agreement) {
        agreement = agreements[id];
        if (agreement.id == 0) revert AgreementNotFound();
    }
}
