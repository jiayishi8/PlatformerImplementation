class Platformer extends Phaser.Scene {
    constructor() {
        super("platformerScene");
    }

    init() {
        this.ACCELERATION = 400;
        this.DRAG = 500;
        this.MAX_X_VELOCITY = 300;
        this.MAX_Y_VELOCITY = 900;
        this.JUMP_VELOCITY = -600;
        this.SCALE = 2.0;

        this.SPAWN_X = 36;
        this.SPAWN_Y = 190;

        this.score = 0;
        this.totalCollectibles = 0;
        this.levelEnded = false;
        this.playerDead = false;
        this.wasOnGround = false;
    }

    create() {
        this.physics.world.gravity.y = 1500;

        this.map = this.add.tilemap("platformerimplementation");

        const industrialTileset = this.map.addTilesetImage(
            "tilemap_packed_industrial",
            "industrial_tiles"
        );

        const foodTileset = this.map.addTilesetImage(
            "tilemap_packed_food",
            "food_tiles"
        );

        const baseTileset = this.map.addTilesetImage(
            "tilemap_packed",
            "tilemap_tiles"
        );

        const interfaceTileset = this.map.addTilesetImage(
            "tilemap_packed_interface",
            "interface_tiles"
        );

        this.tilesets = [
            industrialTileset,
            foodTileset,
            baseTileset,
            interfaceTileset
        ].filter((tileset) => tileset !== null);

        this.spriteSheetKeysByTilesetName = {
            tilemap_packed_industrial: "industrial_sheet",
            tilemap_packed_food: "food_sheet",
            tilemap_packed: "tilemap_sheet",
            tilemap_packed_interface: "interface_sheet"
        };

        this.backgroundLayer = this.createLayerIfPresent("Background");
        this.groundLayer = this.createLayerIfPresent("Ground");
        this.detailsLayer = this.createLayerIfPresent("Details");

        if (this.backgroundLayer) {
            this.backgroundLayer.setDepth(0);
        }

        if (this.groundLayer) {
            this.groundLayer.setDepth(5);

         
            this.groundLayer.setCollisionByExclusion([-1]);
            this.disableNonSolidTileCollision(this.groundLayer);
        }

        if (this.detailsLayer) {
            this.detailsLayer.setDepth(8);
        }

       
        this.physics.world.setBounds(
            0,
            0,
            this.map.widthInPixels,
            this.map.heightInPixels + 600
        );

        this.fallDeathY = this.map.heightInPixels + 80;

        this.createGeneratedTextures();

        my.sprite.player = this.physics.add.sprite(
            this.SPAWN_X,
            this.SPAWN_Y,
            "platformer_characters",
            "tile_0000.png"
        );

        my.sprite.player.setDepth(12);

        
        my.sprite.player.setCollideWorldBounds(false);

        my.sprite.player.setDragX(this.DRAG);
        my.sprite.player.setMaxVelocity(this.MAX_X_VELOCITY, this.MAX_Y_VELOCITY);

        if (this.groundLayer) {
            this.physics.add.collider(my.sprite.player, this.groundLayer);
        }

        this.createCollectibles();
        this.createParticles();
        this.createWaterDeathZones();
        this.createEndGoal();
        this.createUI();

        this.physics.add.overlap(
            my.sprite.player,
            this.collectibleGroup,
            this.collectItem,
            null,
            this
        );

        if (this.waterGroup && this.waterGroup.getLength() > 0) {
            this.physics.add.overlap(
                my.sprite.player,
                this.waterGroup,
                this.drownPlayer,
                null,
                this
            );
        }

        if (this.endZone) {
            this.physics.add.overlap(
                my.sprite.player,
                this.endZone,
                this.finishLevel,
                null,
                this
            );
        }

        cursors = this.input.keyboard.createCursorKeys();
        this.rKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);

        this.input.keyboard.on("keydown-D", () => {
            this.physics.world.drawDebug = !this.physics.world.drawDebug;
            this.physics.world.debugGraphic.clear();
        });

        this.cameras.main.setBounds(
            0,
            0,
            this.map.widthInPixels,
            this.map.heightInPixels
        );

        this.cameras.main.startFollow(my.sprite.player, true, 0.25, 0.25);
        this.cameras.main.setDeadzone(80, 80);
        this.cameras.main.setZoom(this.SCALE);
    }

    update() {
        if (Phaser.Input.Keyboard.JustDown(this.rKey)) {
            this.scene.restart();
            return;
        }

        if (this.levelEnded || this.playerDead) {
            return;
        }

        const player = my.sprite.player;
        const onGround = player.body.blocked.down;

      
        if (player.x < 8) {
            player.x = 8;
            player.body.setVelocityX(0);
        }

        if (player.x > this.map.widthInPixels - 8) {
            player.x = this.map.widthInPixels - 8;
            player.body.setVelocityX(0);
        }

        if (player.y > this.fallDeathY) {
            this.drownPlayer();
            return;
        }

        if (cursors.left.isDown) {
            player.setAccelerationX(-this.ACCELERATION);
            player.resetFlip();

            if (onGround) {
                player.anims.play("walk", true);
                this.startWalkParticles(10);
            }
        } else if (cursors.right.isDown) {
            player.setAccelerationX(this.ACCELERATION);
            player.setFlip(true, false);

            if (onGround) {
                player.anims.play("walk", true);
                this.startWalkParticles(-10);
            }
        } else {
            player.setAccelerationX(0);

            if (onGround) {
                player.anims.play("idle", true);
            }

            my.vfx.walkDust.stop();
        }

        if (!onGround) {
            player.anims.play("jump", true);
            my.vfx.walkDust.stop();
        }

        if (onGround && !this.wasOnGround) {
            my.vfx.landDust.explode(10, player.x, player.y + 12);
        }

        if (onGround && Phaser.Input.Keyboard.JustDown(cursors.up)) {
            player.setVelocityY(this.JUMP_VELOCITY);
            my.vfx.jumpDust.explode(16, player.x, player.y + 12);
            this.playJumpSound();
        }

        this.wasOnGround = onGround;
    }

    createLayerIfPresent(layerName) {
        if (this.map.getLayer(layerName) === null) {
            return null;
        }

        return this.map.createLayer(layerName, this.tilesets, 0, 0);
    }

    disableNonSolidTileCollision(layer) {
        layer.forEachTile((tile) => {
            if (tile.index === -1) {
                return;
            }

            if (this.isNonSolidTile(tile)) {
                tile.setCollision(false, false, false, false);
            }
        });
    }

    isNonSolidTile(tile) {
        if (!tile || !tile.properties) {
            return false;
        }

        return (
            tile.properties.water === true ||
            tile.properties.water === "true" ||
            tile.properties.decorative === true ||
            tile.properties.decorative === "true" ||
            tile.properties.shrub === true ||
            tile.properties.shrub === "true" ||
            tile.properties.collides === false ||
            tile.properties.collides === "false"
        );
    }

    isWaterTile(tile) {
        if (!tile || !tile.properties) {
            return false;
        }

        return (
            tile.properties.water === true ||
            tile.properties.water === "true"
        );
    }

    createGeneratedTextures() {
        if (!this.textures.exists("dustParticle")) {
            const graphics = this.make.graphics({ x: 0, y: 0, add: false });
            graphics.fillStyle(0xd6c8a8, 0.85);
            graphics.fillCircle(4, 4, 4);
            graphics.generateTexture("dustParticle", 8, 8);
            graphics.destroy();
        }

        if (!this.textures.exists("jumpParticle")) {
            const graphics = this.make.graphics({ x: 0, y: 0, add: false });
            graphics.fillStyle(0xffffff, 0.9);
            graphics.fillTriangle(0, 8, 4, 0, 8, 8);
            graphics.generateTexture("jumpParticle", 8, 8);
            graphics.destroy();
        }

        if (!this.textures.exists("collectParticle")) {
            const graphics = this.make.graphics({ x: 0, y: 0, add: false });
            graphics.fillStyle(0xffdd55, 1);
            graphics.fillCircle(4, 4, 4);
            graphics.generateTexture("collectParticle", 8, 8);
            graphics.destroy();
        }
    }

    createParticles() {
        my.vfx.walkDust = this.add.particles(0, 0, "dustParticle", {
            emitting: false,
            frequency: 90,
            quantity: 1,
            lifespan: { min: 250, max: 450 },
            speedX: { min: -25, max: 25 },
            speedY: { min: -35, max: -10 },
            scale: { start: 0.65, end: 0 },
            alpha: { start: 0.55, end: 0 }
        });

        my.vfx.walkDust.setDepth(11);

        my.vfx.jumpDust = this.add.particles(0, 0, "jumpParticle", {
            emitting: false,
            lifespan: { min: 350, max: 600 },
            speed: { min: 70, max: 150 },
            angle: { min: 200, max: 340 },
            gravityY: 900,
            scale: { start: 0.9, end: 0 },
            alpha: { start: 0.8, end: 0 },
            rotate: { min: 0, max: 180 }
        });

        my.vfx.jumpDust.setDepth(11);

        my.vfx.landDust = this.add.particles(0, 0, "dustParticle", {
            emitting: false,
            lifespan: { min: 250, max: 450 },
            speedX: { min: -90, max: 90 },
            speedY: { min: -60, max: -20 },
            scale: { start: 0.75, end: 0 },
            alpha: { start: 0.45, end: 0 }
        });

        my.vfx.landDust.setDepth(11);

        my.vfx.collectBurst = this.add.particles(0, 0, "collectParticle", {
            emitting: false,
            lifespan: { min: 400, max: 800 },
            speed: { min: 80, max: 180 },
            angle: { min: 0, max: 360 },
            gravityY: 500,
            scale: { start: 0.9, end: 0 },
            alpha: { start: 1, end: 0 },
            rotate: { min: 0, max: 360 },
            blendMode: "ADD"
        });

        my.vfx.collectBurst.setDepth(20);
    }

    startWalkParticles(xOffset) {
        my.vfx.walkDust.startFollow(my.sprite.player, xOffset, 12, false);

        if (!my.vfx.walkDust.emitting) {
            my.vfx.walkDust.start();
        }
    }

    createCollectibles() {
        const collectibleSprites = [];
        const foodLayer = this.map.getObjectLayer("food");

        if (foodLayer !== null) {
            for (const object of foodLayer.objects) {
                const textureInfo = this.getTextureInfoFromGid(object.gid);

                const collectible = this.physics.add.staticSprite(
                    object.x + object.width / 2,
                    object.y - object.height / 2,
                    textureInfo.key,
                    textureInfo.frame
                );

                collectible.setDepth(10);
                collectible.refreshBody();
                collectibleSprites.push(collectible);
            }
        }

        this.totalCollectibles = collectibleSprites.length;
        this.collectibleGroup = this.add.group(collectibleSprites);
    }

    getTextureInfoFromGid(gid) {
        if (gid === undefined) {
            return { key: "food_sheet", frame: 14 };
        }

        const cleanGid = gid & 0x1fffffff;
        let matchingTileset = null;

        for (const tileset of this.map.tilesets) {
            if (cleanGid >= tileset.firstgid) {
                matchingTileset = tileset;
            }
        }

        if (matchingTileset === null) {
            return { key: "food_sheet", frame: 14 };
        }

        return {
            key: this.spriteSheetKeysByTilesetName[matchingTileset.name] || "food_sheet",
            frame: cleanGid - matchingTileset.firstgid
        };
    }

    collectItem(player, item) {
        if (!item.active) {
            return;
        }

        const itemX = item.x;
        const itemY = item.y;

        item.disableBody(true, true);

        this.score += 1;
        my.text.collectibles.setText(`Food: ${this.score}/${this.totalCollectibles}`);

        my.vfx.collectBurst.explode(20, itemX, itemY);
        this.playCollectSound();
    }

    createWaterDeathZones() {
        this.waterGroup = this.add.group();

        
        const waterObjectLayer = this.map.getObjectLayer("Water");

        if (waterObjectLayer !== null) {
            for (const object of waterObjectLayer.objects) {
                this.createDeathZone(
                    object.x + object.width / 2,
                    object.y + object.height / 2,
                    object.width,
                    object.height
                );
            }
        }

        
        const tileLayers = [
            this.backgroundLayer,
            this.groundLayer,
            this.detailsLayer
        ].filter((layer) => layer !== null);

        for (const layer of tileLayers) {
            layer.forEachTile((tile) => {
                if (tile.index === -1) {
                    return;
                }

                if (this.isWaterTile(tile)) {
                    this.createDeathZone(
                        tile.pixelX + this.map.tileWidth / 2,
                        tile.pixelY + this.map.tileHeight / 2,
                        this.map.tileWidth,
                        this.map.tileHeight
                    );
                }
            });
        }
    }

    createDeathZone(x, y, width, height) {
        const zone = this.add.zone(x, y, width, height);

        this.physics.add.existing(zone, true);

        zone.body.setSize(width, height);
        zone.body.updateFromGameObject();

        this.waterGroup.add(zone);
    }

    drownPlayer() {
        if (this.playerDead || this.levelEnded) {
            return;
        }

        this.playerDead = true;

        const player = my.sprite.player;

        player.setAcceleration(0, 0);
        player.setVelocity(0, 0);
        player.body.moves = false;
        player.setVisible(false);

        my.vfx.walkDust.stop();

        my.text.drowned.setVisible(true);
        my.text.drowned.setAlpha(1);

        this.cameras.main.shake(180, 0.006);
        this.playDrownSound();

        this.time.delayedCall(1000, () => {
            this.respawnPlayer();
        });
    }

    respawnPlayer() {
        const player = my.sprite.player;

        player.setVisible(true);
        player.body.moves = true;

        player.setPosition(this.SPAWN_X, this.SPAWN_Y);
        player.body.reset(this.SPAWN_X, this.SPAWN_Y);

        player.setAcceleration(0, 0);
        player.setVelocity(0, 0);
        player.setDragX(this.DRAG);

        player.anims.play("idle", true);

        my.text.drowned.setVisible(false);

        this.playerDead = false;
        this.wasOnGround = false;
    }

    createEndGoal() {
        const endLayer = this.map.getObjectLayer("End");

        if (endLayer === null) {
            console.warn(
                "didnt work (end goal)"
            );
            return;
        }

        const goalObject = endLayer.objects.find((object) => object.name === "goal");

        if (goalObject === undefined) {
            console.warn("no object named goal found on the end layer");
            return;
        }

        this.endZone = this.add.zone(
            goalObject.x + goalObject.width / 2,
            goalObject.y + goalObject.height / 2,
            goalObject.width,
            goalObject.height
        );

        this.physics.add.existing(this.endZone, true);

        this.endZone.body.setSize(goalObject.width, goalObject.height);
        this.endZone.body.updateFromGameObject();
    }

    createUI() {
        my.text.collectibles = this.add.text(
            16,
            16,
            `Food: ${this.score}/${this.totalCollectibles}`,
            {
                fontFamily: "monospace",
                fontSize: "20px",
                color: "#ffffff",
                stroke: "#000000",
                strokeThickness: 4
            }
        );

        my.text.collectibles.setScrollFactor(0);
        my.text.collectibles.setDepth(1000);

        my.text.restart = this.add.text(
            16,
            44,
            "Arrows to move/jump  •  R to restart",
            {
                fontFamily: "monospace",
                fontSize: "14px",
                color: "#ffffff",
                stroke: "#000000",
                strokeThickness: 3
            }
        );

        my.text.restart.setScrollFactor(0);
        my.text.restart.setDepth(1000);

        my.text.drowned = this.add.text(
            this.cameras.main.width / 2,
            this.cameras.main.height / 2,
            "You Drowned!",
            {
                fontFamily: "monospace",
                fontSize: "42px",
                color: "#ffffff",
                backgroundColor: "#000000cc",
                padding: {
                    x: 24,
                    y: 16
                }
            }
        );

        my.text.drowned.setOrigin(0.5);
        my.text.drowned.setScrollFactor(0);
        my.text.drowned.setDepth(2000);
        my.text.drowned.setVisible(false);
    }

    finishLevel() {
        if (this.levelEnded || this.playerDead) {
            return;
        }

        this.levelEnded = true;

        my.sprite.player.setAcceleration(0, 0);
        my.sprite.player.setVelocity(0, 0);
        my.vfx.walkDust.stop();

        this.physics.pause();
        this.playWinSound();

        const message = [
            "LEVEL COMPLETE!",
            `Food collected: ${this.score}/${this.totalCollectibles}`,
            "Press R to restart"
        ].join("\n");

        my.text.end = this.add.text(
            this.cameras.main.width / 2,
            this.cameras.main.height / 2,
            message,
            {
                fontFamily: "monospace",
                fontSize: "34px",
                align: "center",
                color: "#ffffff",
                backgroundColor: "#000000cc",
                padding: {
                    x: 24,
                    y: 18
                }
            }
        );

        my.text.end.setOrigin(0.5);
        my.text.end.setScrollFactor(0);
        my.text.end.setDepth(2000);
    }

    playTone(frequency, duration, waveType, volume) {
        try {
            if (!this.sound || !this.sound.context) {
                return;
            }

            const audioContext = this.sound.context;

            if (audioContext.state === "suspended") {
                audioContext.resume();
            }

            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            const currentTime = audioContext.currentTime;

            oscillator.type = waveType;
            oscillator.frequency.setValueAtTime(frequency, currentTime);

            gain.gain.setValueAtTime(volume, currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, currentTime + duration);

            oscillator.connect(gain);
            gain.connect(audioContext.destination);

            oscillator.start(currentTime);
            oscillator.stop(currentTime + duration);
        } catch (error) {
        }
    }

    playJumpSound() {
        this.playTone(330, 0.08, "square", 0.035);
    }

    playCollectSound() {
        this.playTone(660, 0.06, "triangle", 0.04);

        this.time.delayedCall(70, () => {
            this.playTone(880, 0.08, "triangle", 0.035);
        });
    }

    playDrownSound() {
        this.playTone(180, 0.16, "sine", 0.04);

        this.time.delayedCall(120, () => {
            this.playTone(100, 0.22, "sine", 0.035);
        });
    }

    playWinSound() {
        this.playTone(523, 0.09, "triangle", 0.035);

        this.time.delayedCall(110, () => {
            this.playTone(659, 0.09, "triangle", 0.035);
        });

        this.time.delayedCall(220, () => {
            this.playTone(784, 0.13, "triangle", 0.035);
        });
    }
}