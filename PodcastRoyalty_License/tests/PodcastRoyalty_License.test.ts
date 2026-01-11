import { describe, expect, it, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

const accounts = simnet.getAccounts();
const deployer = accounts.get('deployer')!;
const creator1 = accounts.get('wallet_1')!;
const creator2 = accounts.get('wallet_2')!;
const listener1 = accounts.get('wallet_3')!;
const listener2 = accounts.get('wallet_4')!;
const sponsor = accounts.get('wallet_5')!;

describe('PodcastRoyalty - Podcast Content Licensing', () => {
  
  beforeEach(() => {
    simnet.setEpoch('3.0');
  });

  describe('Podcast Creation', () => {
    it('should allow creator to create a podcast', () => {
      const timestamp = 1704067200; // 2024-01-01
      
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('The Tech Show'),
          Cl.stringUtf8('A podcast about technology and innovation'),
          Cl.stringAscii('Technology'),
          Cl.stringAscii('https://example.com/cover.jpg'),
          Cl.uint(timestamp)
        ],
        creator1
      );

      expect(result).toBeOk(Cl.uint(1));
    });

    it('should reject podcast with empty title', () => {
      const timestamp = 1704067200;
      
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii(''),
          Cl.stringUtf8('Description here'),
          Cl.stringAscii('Comedy'),
          Cl.stringAscii('https://example.com/cover.jpg'),
          Cl.uint(timestamp)
        ],
        creator1
      );

      expect(result).toBeErr(Cl.uint(207)); // err-invalid-input
    });

    it('should track creator stats after creating podcast', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Business Insights'),
          Cl.stringUtf8('Learn about business and entrepreneurship'),
          Cl.stringAscii('Business'),
          Cl.stringAscii('https://example.com/business-cover.jpg'),
          Cl.uint(timestamp)
        ],
        creator1
      );

      const { result } = simnet.callReadOnlyFn(
        'PodcastRoyalty_License',
        'get-creator-stats',
        [Cl.principal(creator1)],
        creator1
      );

      expect(Cl.prettyPrint(result)).toContain('total-podcasts: u1');
    });
  });

  describe('Episode Publishing', () => {
    it('should allow creator to publish episode', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      
      // Create podcast first
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Daily News'),
          Cl.stringUtf8('Your daily news source'),
          Cl.stringAscii('News'),
          Cl.stringAscii('https://example.com/news-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      // Publish episode
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1), // podcast-id
          Cl.stringAscii('Episode 1: Breaking Tech News'),
          Cl.stringAscii('https://cdn.example.com/episode1.mp3'),
          Cl.uint(3600), // 1 hour duration
          Cl.uint(500000), // 0.5 STX price
          Cl.stringAscii('Commercial'),
          Cl.bool(false), // not exclusive
          Cl.uint(publishTime)
        ],
        creator1
      );

      expect(result).toBeOk(Cl.uint(1));
    });

    it('should reject episode from non-creator', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Private Podcast'),
          Cl.stringUtf8('My private content'),
          Cl.stringAscii('Personal'),
          Cl.stringAscii('https://example.com/private-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Unauthorized Episode'),
          Cl.stringAscii('https://cdn.example.com/hack.mp3'),
          Cl.uint(1800),
          Cl.uint(100000),
          Cl.stringAscii('Basic'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator2 // Different creator
      );

      expect(result).toBeErr(Cl.uint(202)); // err-unauthorized
    });

    it('should update podcast episode count', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Storytelling Podcast'),
          Cl.stringUtf8('Amazing stories'),
          Cl.stringAscii('Fiction'),
          Cl.stringAscii('https://example.com/story-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Story 1'),
          Cl.stringAscii('https://cdn.example.com/story1.mp3'),
          Cl.uint(2400),
          Cl.uint(300000),
          Cl.stringAscii('Premium'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator1
      );

      const { result } = simnet.callReadOnlyFn(
        'PodcastRoyalty_License',
        'get-podcast',
        [Cl.uint(1)],
        creator1
      );

      const podcast = result.expectSome();
      expect(Cl.prettyPrint(podcast)).toContain('total-episodes: u1');
    });
  });

  describe('Collaborator Management', () => {
    it('should allow adding collaborators with split percentage', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      
      // Create and publish
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Co-hosted Show'),
          Cl.stringUtf8('A show with multiple hosts'),
          Cl.stringAscii('Interview'),
          Cl.stringAscii('https://example.com/cohost-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Episode 1'),
          Cl.stringAscii('https://cdn.example.com/ep1.mp3'),
          Cl.uint(3000),
          Cl.uint(1000000),
          Cl.stringAscii('Commercial'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator1
      );

      // Add collaborator
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'add-collaborator',
        [
          Cl.uint(1), // episode-id
          Cl.principal(creator2), // collaborator
          Cl.uint(30), // 30% split
          Cl.stringAscii('Co-host')
        ],
        creator1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject invalid split percentage', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Test Show'),
          Cl.stringUtf8('Test content'),
          Cl.stringAscii('Test'),
          Cl.stringAscii('https://example.com/test.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Test Episode'),
          Cl.stringAscii('https://cdn.example.com/test.mp3'),
          Cl.uint(1200),
          Cl.uint(500000),
          Cl.stringAscii('Basic'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'add-collaborator',
        [
          Cl.uint(1),
          Cl.principal(creator2),
          Cl.uint(150), // Invalid: over 100%
          Cl.stringAscii('Producer')
        ],
        creator1
      );

      expect(result).toBeErr(Cl.uint(209)); // err-invalid-split
    });
  });

  describe('Episode Licensing', () => {
    it('should allow listener to purchase episode license', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      const purchaseTime = 1704240000;
      const duration = 2592000; // 30 days
      
      // Setup podcast and episode
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Premium Content'),
          Cl.stringUtf8('Exclusive premium podcast'),
          Cl.stringAscii('Education'),
          Cl.stringAscii('https://example.com/premium-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Premium Episode 1'),
          Cl.stringAscii('https://cdn.example.com/premium1.mp3'),
          Cl.uint(4500),
          Cl.uint(2000000), // 2 STX
          Cl.stringAscii('Premium'),
          Cl.bool(true),
          Cl.uint(publishTime)
        ],
        creator1
      );

      // Purchase license
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'purchase-episode-license',
        [
          Cl.uint(1), // episode-id
          Cl.uint(duration),
          Cl.stringAscii('Premium'),
          Cl.uint(purchaseTime)
        ],
        listener1
      );

      expect(result).toBeOk(Cl.uint(1)); // license-id
    });

    it('should verify valid license access', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      const purchaseTime = 1704240000;
      const checkTime = 1704326400; // Within license period
      const duration = 2592000;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Access Test Show'),
          Cl.stringUtf8('Testing access controls'),
          Cl.stringAscii('Test'),
          Cl.stringAscii('https://example.com/access-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Access Test Episode'),
          Cl.stringAscii('https://cdn.example.com/access.mp3'),
          Cl.uint(1800),
          Cl.uint(1000000),
          Cl.stringAscii('Basic'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'purchase-episode-license',
        [
          Cl.uint(1),
          Cl.uint(duration),
          Cl.stringAscii('Basic'),
          Cl.uint(purchaseTime)
        ],
        listener1
      );

      const { result } = simnet.callReadOnlyFn(
        'PodcastRoyalty_License',
        'has-valid-access',
        [
          Cl.principal(listener1),
          Cl.uint(1),
          Cl.uint(checkTime)
        ],
        listener1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject duplicate license purchase', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      const purchaseTime = 1704240000;
      const duration = 2592000;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Duplicate Test'),
          Cl.stringUtf8('Testing duplicate purchases'),
          Cl.stringAscii('Test'),
          Cl.stringAscii('https://example.com/dup-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Duplicate Test Episode'),
          Cl.stringAscii('https://cdn.example.com/dup.mp3'),
          Cl.uint(2100),
          Cl.uint(800000),
          Cl.stringAscii('Basic'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator1
      );

      // First purchase
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'purchase-episode-license',
        [Cl.uint(1), Cl.uint(duration), Cl.stringAscii('Basic'), Cl.uint(purchaseTime)],
        listener1
      );

      // Second purchase attempt
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'purchase-episode-license',
        [Cl.uint(1), Cl.uint(duration), Cl.stringAscii('Basic'), Cl.uint(purchaseTime)],
        listener1
      );

      expect(result).toBeErr(Cl.uint(206)); // err-already-licensed
    });
  });

  describe('Stream Recording', () => {
    it('should allow licensed user to record stream', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      const purchaseTime = 1704240000;
      const streamTime = 1704326400;
      const duration = 2592000;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Streaming Test'),
          Cl.stringUtf8('Test streaming analytics'),
          Cl.stringAscii('Analytics'),
          Cl.stringAscii('https://example.com/stream-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Stream Test Episode'),
          Cl.stringAscii('https://cdn.example.com/stream.mp3'),
          Cl.uint(3600),
          Cl.uint(500000),
          Cl.stringAscii('Basic'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'purchase-episode-license',
        [Cl.uint(1), Cl.uint(duration), Cl.stringAscii('Basic'), Cl.uint(purchaseTime)],
        listener1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'record-stream',
        [
          Cl.uint(1), // episode-id
          Cl.uint(1800), // listened 30 minutes
          Cl.uint(streamTime)
        ],
        listener1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject stream recording without license', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      const streamTime = 1704240000;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Protected Content'),
          Cl.stringUtf8('License required'),
          Cl.stringAscii('Premium'),
          Cl.stringAscii('https://example.com/protected-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Protected Episode'),
          Cl.stringAscii('https://cdn.example.com/protected.mp3'),
          Cl.uint(2700),
          Cl.uint(1500000),
          Cl.stringAscii('Premium'),
          Cl.bool(true),
          Cl.uint(publishTime)
        ],
        creator1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'record-stream',
        [Cl.uint(1), Cl.uint(900), Cl.uint(streamTime)],
        listener1 // No license
      );

      expect(result).toBeErr(Cl.uint(202)); // err-unauthorized
    });
  });

  describe('Sponsorships', () => {
    it('should allow sponsor to add sponsorship', () => {
      const createTime = 1704067200;
      const publishTime = 1704153600;
      const sponsorTime = 1704240000;
      const sponsorEnd = 1706832000; // 30 days later
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Sponsored Show'),
          Cl.stringUtf8('We accept sponsorships'),
          Cl.stringAscii('Business'),
          Cl.stringAscii('https://example.com/sponsor-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'publish-episode',
        [
          Cl.uint(1),
          Cl.stringAscii('Sponsored Episode'),
          Cl.stringAscii('https://cdn.example.com/sponsored.mp3'),
          Cl.uint(3000),
          Cl.uint(1000000),
          Cl.stringAscii('Commercial'),
          Cl.bool(false),
          Cl.uint(publishTime)
        ],
        creator1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'add-sponsorship',
        [
          Cl.uint(1), // episode-id
          Cl.stringUtf8('This episode is brought to you by BrandX'),
          Cl.uint(5000000), // 5 STX sponsorship
          Cl.uint(sponsorTime),
          Cl.uint(sponsorEnd)
        ],
        sponsor
      );

      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe('Podcast Subscriptions', () => {
    it('should allow user to subscribe to podcast', () => {
      const createTime = 1704067200;
      const subscribeTime = 1704240000;
      const duration = 2592000; // 30 days
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Subscription Show'),
          Cl.stringUtf8('Subscribe for exclusive content'),
          Cl.stringAscii('Exclusive'),
          Cl.stringAscii('https://example.com/sub-cover.jpg'),
          Cl.uint(createTime)
        ],
        creator1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'subscribe-to-podcast',
        [
          Cl.uint(1), // podcast-id
          Cl.stringAscii('Premium'),
          Cl.uint(duration),
          Cl.uint(subscribeTime)
        ],
        listener1
      );

      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe('Platform Administration', () => {
    it('should allow owner to update platform fee', () => {
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'set-platform-fee',
        [Cl.uint(5)], // 5%
        deployer
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject fee update from non-owner', () => {
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'set-platform-fee',
        [Cl.uint(7)],
        creator1 // Not owner
      );

      expect(result).toBeErr(Cl.uint(200)); // err-owner-only
    });

    it('should reject fee above maximum', () => {
      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'set-platform-fee',
        [Cl.uint(15)], // Above 10% max
        deployer
      );

      expect(result).toBeErr(Cl.uint(207)); // err-invalid-input
    });
  });

  describe('Podcast Management', () => {
    it('should allow creator to deactivate podcast', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Temporary Show'),
          Cl.stringUtf8('To be deactivated'),
          Cl.stringAscii('Test'),
          Cl.stringAscii('https://example.com/temp-cover.jpg'),
          Cl.uint(timestamp)
        ],
        creator1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'deactivate-podcast',
        [Cl.uint(1)],
        creator1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject deactivation from non-creator', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'PodcastRoyalty_License',
        'create-podcast',
        [
          Cl.stringAscii('Protected Show'),
          Cl.stringUtf8('Cannot be deactivated by others'),
          Cl.stringAscii('Protected'),
          Cl.stringAscii('https://example.com/protected-cover.jpg'),
          Cl.uint(timestamp)
        ],
        creator1
      );

      const { result } = simnet.callPublicFn(
        'PodcastRoyalty_License',
        'deactivate-podcast',
        [Cl.uint(1)],
        creator2 // Different creator
      );

      expect(result).toBeErr(Cl.uint(202)); // err-unauthorized
    });
  });
});