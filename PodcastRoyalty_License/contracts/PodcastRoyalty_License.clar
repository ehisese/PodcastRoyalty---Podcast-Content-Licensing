;; PodcastRoyalty - Podcast Content Licensing Smart Contract
;; A decentralized platform for podcast licensing, royalty distribution, and content monetization

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u200))
(define-constant err-not-found (err u201))
(define-constant err-unauthorized (err u202))
(define-constant err-already-exists (err u203))
(define-constant err-invalid-price (err u204))
(define-constant err-insufficient-funds (err u205))
(define-constant err-already-licensed (err u206))
(define-constant err-invalid-input (err u207))
(define-constant err-license-expired (err u208))
(define-constant err-invalid-split (err u209))
(define-constant err-not-collaborator (err u210))

;; Data Variables
(define-data-var platform-fee-percentage uint u3) ;; 3% platform fee
(define-data-var next-podcast-id uint u1)
(define-data-var next-episode-id uint u1)
(define-data-var next-license-id uint u1)
(define-data-var total-platform-revenue uint u0)

;; Data Maps

;; Podcast Shows
(define-map podcasts
  { podcast-id: uint }
  {
    creator: principal,
    title: (string-ascii 256),
    description: (string-utf8 512),
    category: (string-ascii 64),
    cover-art-url: (string-ascii 256),
    is-active: bool,
    total-episodes: uint,
    total-revenue: uint,
    created-at: uint
  }
)

;; Individual Episodes
(define-map episodes
  { episode-id: uint }
  {
    podcast-id: uint,
    title: (string-ascii 256),
    audio-url: (string-ascii 256),
    duration: uint,
    price: uint,
    license-type: (string-ascii 32),
    is-exclusive: bool,
    total-streams: uint,
    total-revenue: uint,
    published-at: uint
  }
)

;; Episode Licenses
(define-map episode-licenses
  { license-id: uint }
  {
    episode-id: uint,
    licensee: principal,
    license-duration: uint,
    purchased-at: uint,
    expires-at: uint,
    is-active: bool,
    license-tier: (string-ascii 32)
  }
)

;; User Episode Access
(define-map user-episode-access
  { user: principal, episode-id: uint }
  {
    license-id: uint,
    expires-at: uint,
    access-type: (string-ascii 32)
  }
)

;; Collaborator Splits (for co-hosts, producers, etc.)
(define-map episode-collaborators
  { episode-id: uint, collaborator: principal }
  {
    split-percentage: uint,
    role: (string-ascii 32),
    total-earned: uint
  }
)

;; Podcast Subscriptions
(define-map podcast-subscriptions
  { user: principal, podcast-id: uint }
  {
    subscription-tier: (string-ascii 32),
    started-at: uint,
    expires-at: uint,
    auto-renew: bool
  }
)

;; Stream Analytics
(define-map episode-streams
  { episode-id: uint, listener: principal }
  {
    stream-count: uint,
    last-streamed: uint,
    total-duration-listened: uint
  }
)

;; Royalty Withdrawals
(define-map pending-royalties
  { recipient: principal }
  { amount: uint }
)

;; Creator Stats
(define-map creator-stats
  { creator: principal }
  {
    total-podcasts: uint,
    total-episodes: uint,
    total-revenue: uint,
    total-streams: uint
  }
)

;; Sponsorship Deals
(define-map episode-sponsorships
  { episode-id: uint, sponsor: principal }
  {
    amount: uint,
    message: (string-utf8 256),
    timestamp-start: uint,
    timestamp-end: uint,
    is-active: bool
  }
)

;; Read-only functions

(define-read-only (get-podcast (podcast-id uint))
  (map-get? podcasts { podcast-id: podcast-id })
)

(define-read-only (get-episode (episode-id uint))
  (map-get? episodes { episode-id: episode-id })
)

(define-read-only (get-license (license-id uint))
  (map-get? episode-licenses { license-id: license-id })
)

(define-read-only (get-user-episode-access (user principal) (episode-id uint))
  (map-get? user-episode-access { user: user, episode-id: episode-id })
)

(define-read-only (has-valid-access (user principal) (episode-id uint) (current-time uint))
  (match (get-user-episode-access user episode-id)
    access-info
      (if (>= (get expires-at access-info) current-time)
        (ok true)
        (ok false))
    (ok false)
  )
)

(define-read-only (get-collaborator-info (episode-id uint) (collaborator principal))
  (map-get? episode-collaborators { episode-id: episode-id, collaborator: collaborator })
)

(define-read-only (get-subscription (user principal) (podcast-id uint))
  (map-get? podcast-subscriptions { user: user, podcast-id: podcast-id })
)

(define-read-only (get-stream-stats (episode-id uint) (listener principal))
  (map-get? episode-streams { episode-id: episode-id, listener: listener })
)

(define-read-only (get-pending-royalties (recipient principal))
  (default-to 
    { amount: u0 }
    (map-get? pending-royalties { recipient: recipient })
  )
)

(define-read-only (get-creator-stats (creator principal))
  (default-to 
    { total-podcasts: u0, total-episodes: u0, total-revenue: u0, total-streams: u0 }
    (map-get? creator-stats { creator: creator })
  )
)

(define-read-only (get-sponsorship (episode-id uint) (sponsor principal))
  (map-get? episode-sponsorships { episode-id: episode-id, sponsor: sponsor })
)

(define-read-only (get-platform-fee)
  (var-get platform-fee-percentage)
)

(define-read-only (calculate-platform-fee (amount uint))
  (/ (* amount (var-get platform-fee-percentage)) u100)
)

(define-read-only (get-total-platform-revenue)
  (var-get total-platform-revenue)
)

;; Public functions

(define-public (create-podcast 
  (title (string-ascii 256))
  (description (string-utf8 512))
  (category (string-ascii 64))
  (cover-art-url (string-ascii 256))
  (timestamp uint))
  
  (let
    (
      (podcast-id (var-get next-podcast-id))
    )
    
    ;; Validate inputs
    (asserts! (> (len title) u0) err-invalid-input)
    (asserts! (> (len category) u0) err-invalid-input)
    
    ;; Create podcast record
    (map-set podcasts
      { podcast-id: podcast-id }
      {
        creator: tx-sender,
        title: title,
        description: description,
        category: category,
        cover-art-url: cover-art-url,
        is-active: true,
        total-episodes: u0,
        total-revenue: u0,
        created-at: timestamp
      }
    )
    
    ;; Update creator stats
    (match (map-get? creator-stats { creator: tx-sender })
      existing-stats
        (map-set creator-stats
          { creator: tx-sender }
          (merge existing-stats { total-podcasts: (+ (get total-podcasts existing-stats) u1) })
        )
      (map-set creator-stats
        { creator: tx-sender }
        { total-podcasts: u1, total-episodes: u0, total-revenue: u0, total-streams: u0 }
      )
    )
    
    ;; Increment podcast ID
    (var-set next-podcast-id (+ podcast-id u1))
    
    (ok podcast-id)
  )
)

(define-public (publish-episode
  (podcast-id uint)
  (title (string-ascii 256))
  (audio-url (string-ascii 256))
  (duration uint)
  (price uint)
  (license-type (string-ascii 32))
  (is-exclusive bool)
  (timestamp uint))
  
  (let
    (
      (podcast (unwrap! (get-podcast podcast-id) err-not-found))
      (episode-id (var-get next-episode-id))
    )
    
    ;; Only podcast creator can publish episodes
    (asserts! (is-eq tx-sender (get creator podcast)) err-unauthorized)
    (asserts! (get is-active podcast) err-not-found)
    (asserts! (> (len title) u0) err-invalid-input)
    (asserts! (> duration u0) err-invalid-input)
    
    ;; Create episode record
    (map-set episodes
      { episode-id: episode-id }
      {
        podcast-id: podcast-id,
        title: title,
        audio-url: audio-url,
        duration: duration,
        price: price,
        license-type: license-type,
        is-exclusive: is-exclusive,
        total-streams: u0,
        total-revenue: u0,
        published-at: timestamp
      }
    )
    
    ;; Update podcast stats
    (map-set podcasts
      { podcast-id: podcast-id }
      (merge podcast { total-episodes: (+ (get total-episodes podcast) u1) })
    )
    
    ;; Update creator stats
    (let
      (
        (stats (get-creator-stats tx-sender))
      )
      (map-set creator-stats
        { creator: tx-sender }
        (merge stats { total-episodes: (+ (get total-episodes stats) u1) })
      )
    )
    
    ;; Increment episode ID
    (var-set next-episode-id (+ episode-id u1))
    
    (ok episode-id)
  )
)

(define-public (add-collaborator
  (episode-id uint)
  (collaborator principal)
  (split-percentage uint)
  (role (string-ascii 32)))
  
  (let
    (
      (episode (unwrap! (get-episode episode-id) err-not-found))
      (podcast (unwrap! (get-podcast (get podcast-id episode)) err-not-found))
    )
    
    ;; Only podcast creator can add collaborators
    (asserts! (is-eq tx-sender (get creator podcast)) err-unauthorized)
    (asserts! (<= split-percentage u100) err-invalid-split)
    (asserts! (> split-percentage u0) err-invalid-split)
    
    ;; Add collaborator
    (map-set episode-collaborators
      { episode-id: episode-id, collaborator: collaborator }
      {
        split-percentage: split-percentage,
        role: role,
        total-earned: u0
      }
    )
    
    (ok true)
  )
)

(define-public (purchase-episode-license
  (episode-id uint)
  (duration uint)
  (license-tier (string-ascii 32))
  (current-time uint))
  
  (let
    (
      (episode (unwrap! (get-episode episode-id) err-not-found))
      (episode-podcast-id (get podcast-id episode))
      (podcast (unwrap! (get-podcast episode-podcast-id) err-not-found))
      (price (get price episode))
      (platform-fee (calculate-platform-fee price))
      (net-revenue (- price platform-fee))
      (license-id (var-get next-license-id))
      (expires-at (+ current-time duration))
    )
    
    ;; Check if user already has valid license
    (match (get-user-episode-access tx-sender episode-id)
      existing-access
        (asserts! (< (get expires-at existing-access) current-time) err-already-licensed)
      true
    )
    
    ;; Transfer payment (handled by distribute-royalties)
    (try! (distribute-episode-royalties episode-id episode-podcast-id net-revenue))
    
    ;; Transfer platform fee
    (try! (stx-transfer? platform-fee tx-sender contract-owner))
    (var-set total-platform-revenue (+ (var-get total-platform-revenue) platform-fee))
    
    ;; Create license record
    (map-set episode-licenses
      { license-id: license-id }
      {
        episode-id: episode-id,
        licensee: tx-sender,
        license-duration: duration,
        purchased-at: current-time,
        expires-at: expires-at,
        is-active: true,
        license-tier: license-tier
      }
    )
    
    ;; Grant user access
    (map-set user-episode-access
      { user: tx-sender, episode-id: episode-id }
      {
        license-id: license-id,
        expires-at: expires-at,
        access-type: license-tier
      }
    )
    
    ;; Update episode stats
    (map-set episodes
      { episode-id: episode-id }
      (merge episode { total-revenue: (+ (get total-revenue episode) price) })
    )
    
    ;; Update podcast stats
    (map-set podcasts
      { podcast-id: episode-podcast-id }
      (merge podcast { total-revenue: (+ (get total-revenue podcast) price) })
    )
    
    ;; Increment license ID
    (var-set next-license-id (+ license-id u1))
    
    (ok license-id)
  )
)

(define-private (distribute-episode-royalties (episode-id uint) (podcast-id uint) (amount uint))
  (let
    (
      (podcast (unwrap! (get-podcast podcast-id) err-not-found))
      (creator (get creator podcast))
    )
    
    ;; Transfer to creator (they'll handle collaborator splits via withdraw)
    (try! (stx-transfer? amount tx-sender creator))
    
    ;; Update creator revenue stats
    (let
      (
        (stats (get-creator-stats creator))
      )
      (map-set creator-stats
        { creator: creator }
        (merge stats { total-revenue: (+ (get total-revenue stats) amount) })
      )
    )
    
    (ok true)
  )
)

(define-public (record-stream
  (episode-id uint)
  (duration-listened uint)
  (current-time uint))
  
  (let
    (
      (episode (unwrap! (get-episode episode-id) err-not-found))
      (podcast-id (get podcast-id episode))
    )
    
    ;; Verify user has valid access
    (asserts! (unwrap! (has-valid-access tx-sender episode-id current-time) err-unauthorized) err-unauthorized)
    
    ;; Update stream stats
    (match (get-stream-stats episode-id tx-sender)
      existing-stats
        (map-set episode-streams
          { episode-id: episode-id, listener: tx-sender }
          {
            stream-count: (+ (get stream-count existing-stats) u1),
            last-streamed: current-time,
            total-duration-listened: (+ (get total-duration-listened existing-stats) duration-listened)
          }
        )
      (map-set episode-streams
        { episode-id: episode-id, listener: tx-sender }
        {
          stream-count: u1,
          last-streamed: current-time,
          total-duration-listened: duration-listened
        }
      )
    )
    
    ;; Update episode total streams
    (map-set episodes
      { episode-id: episode-id }
      (merge episode { total-streams: (+ (get total-streams episode) u1) })
    )
    
    ;; Update creator stats
    (let
      (
        (podcast (unwrap! (get-podcast podcast-id) err-not-found))
        (creator (get creator podcast))
        (creator-statistics (get-creator-stats creator))
      )
      (map-set creator-stats
        { creator: creator }
        (merge creator-statistics { total-streams: (+ (get total-streams creator-statistics) u1) })
      )
    )
    
    (ok true)
  )
)

(define-public (subscribe-to-podcast
  (podcast-id uint)
  (subscription-tier (string-ascii 32))
  (duration uint)
  (current-time uint))
  
  (let
    (
      (podcast (unwrap! (get-podcast podcast-id) err-not-found))
      (expires-at (+ current-time duration))
    )
    
    (asserts! (get is-active podcast) err-not-found)
    
    ;; Create/update subscription
    (map-set podcast-subscriptions
      { user: tx-sender, podcast-id: podcast-id }
      {
        subscription-tier: subscription-tier,
        started-at: current-time,
        expires-at: expires-at,
        auto-renew: false
      }
    )
    
    (ok true)
  )
)

(define-public (add-sponsorship
  (episode-id uint)
  (message (string-utf8 256))
  (amount uint)
  (timestamp-start uint)
  (timestamp-end uint))
  
  (let
    (
      (episode (unwrap! (get-episode episode-id) err-not-found))
      (podcast (unwrap! (get-podcast (get podcast-id episode)) err-not-found))
      (creator (get creator podcast))
    )
    
    (asserts! (> amount u0) err-invalid-input)
    
    ;; Transfer sponsorship payment to creator
    (try! (stx-transfer? amount tx-sender creator))
    
    ;; Record sponsorship
    (map-set episode-sponsorships
      { episode-id: episode-id, sponsor: tx-sender }
      {
        amount: amount,
        message: message,
        timestamp-start: timestamp-start,
        timestamp-end: timestamp-end,
        is-active: true
      }
    )
    
    ;; Update episode revenue
    (map-set episodes
      { episode-id: episode-id }
      (merge episode { total-revenue: (+ (get total-revenue episode) amount) })
    )
    
    (ok true)
  )
)

(define-public (withdraw-royalties (episode-id uint))
  (let
    (
      (collab-info (unwrap! (get-collaborator-info episode-id tx-sender) err-not-collaborator))
      (pending (get-pending-royalties tx-sender))
      (amount (get amount pending))
    )
    
    (asserts! (> amount u0) err-insufficient-funds)
    
    ;; Transfer royalties
    (try! (as-contract (stx-transfer? amount tx-sender tx-sender)))
    
    ;; Reset pending royalties
    (map-set pending-royalties
      { recipient: tx-sender }
      { amount: u0 }
    )
    
    ;; Update collaborator earned amount
    (map-set episode-collaborators
      { episode-id: episode-id, collaborator: tx-sender }
      (merge collab-info { total-earned: (+ (get total-earned collab-info) amount) })
    )
    
    (ok amount)
  )
)

(define-public (deactivate-podcast (podcast-id uint))
  (let
    (
      (podcast (unwrap! (get-podcast podcast-id) err-not-found))
    )
    
    (asserts! (is-eq tx-sender (get creator podcast)) err-unauthorized)
    
    (map-set podcasts
      { podcast-id: podcast-id }
      (merge podcast { is-active: false })
    )
    
    (ok true)
  )
)

;; Admin functions

(define-public (set-platform-fee (new-fee uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (asserts! (<= new-fee u10) err-invalid-input) ;; Max 10% fee
    (var-set platform-fee-percentage new-fee)
    (ok true)
  )
)