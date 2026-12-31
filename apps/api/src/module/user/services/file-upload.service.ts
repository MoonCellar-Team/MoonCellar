import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  type PutObjectCommandInput,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  type IGetFileRequest,
  type IGetFileResponse,
} from "@mooncellar/schemas";
import { mimeToExt } from "../../../shared/constants";
import {
  downloadRemoteImage,
  type IRemoteFetchOptions,
} from "../../../shared/remote-image";
import {
  fromShardedObjectKey,
  getS3Bucket,
  getS3Config,
  getS3KeyFromUrl,
  getS3ObjectKey,
  getS3PublicCacheDirs,
  getS3PublicUrl,
  getS3Shard,
  invalidateS3PublicCache,
  isS3ShardedLayout,
  S3_FOLDERS,
  shouldSkipS3Acl,
  type S3Folder,
} from "../../../shared/s3";

const DELETE_BATCH_SIZE = 1000;
const SHARDED_DELETE_CONCURRENCY = 16;

export interface IStoredObject {
  key: string;
  etag?: string;
  size?: number;
  lastModified?: Date;
}

@Injectable()
export class FileService {
  private readonly logger = new Logger(FileService.name);
  private readonly s3Client = new S3Client(getS3Config());
  private readonly bucket = getS3Bucket();

  getPublicUrl(folder: S3Folder, key: string) {
    return getS3PublicUrl(folder, key);
  }

  getKeyFromUrl(folder: S3Folder, url?: string | null) {
    return getS3KeyFromUrl(folder, url);
  }

  getFolders(): S3Folder[] {
    return Object.values(S3_FOLDERS);
  }

  async uploadObject(
    Body: PutObjectCommandInput["Body"],
    key: string,
    folder: S3Folder
  ) {
    try {
      const result = await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: getS3ObjectKey(folder, key),
          Body,
        })
      );

      await invalidateS3PublicCache(
        getS3PublicCacheDirs(folder, key),
        this.logger
      );

      return result;
    } catch (err) {
      this.logger.error(err, `Failed to upload object: ${folder}/${key}`);
      throw err;
    }
  }

  async uploadFile(
    file: Express.Multer.File,
    key: string,
    folder: S3Folder,
    mimetype?: string,
    isPrivate?: boolean
  ): Promise<string | undefined> {
    try {
      if (!file) return undefined;

      const contentType = file.mimetype || mimetype;
      const ext = mimeToExt[contentType];
      const storedKey = ext ? `${key}.${ext}` : key;

      const command: PutObjectCommandInput = {
        Bucket: this.bucket,
        Key: getS3ObjectKey(folder, storedKey),
        Body: file.buffer,
        ContentType: contentType,
      };

      if (!shouldSkipS3Acl()) {
        command.ACL = isPrivate ? "private" : "public-read";
      }

      await this.s3Client.send(new PutObjectCommand(command));

      await invalidateS3PublicCache(
        getS3PublicCacheDirs(folder, storedKey),
        this.logger
      );

      return storedKey;
    } catch (err) {
      this.logger.error(err, `Failed to upload file: ${folder}/${key}`);
      throw err;
    }
  }

  async uploadPublicImage(
    file: Express.Multer.File,
    key: string,
    folder: S3Folder
  ) {
    if (!mimeToExt[file.mimetype]) {
      throw new BadRequestException(`Unsupported image type: ${file.mimetype}`);
    }

    const storedKey = await this.uploadFile(file, key, folder);

    if (!storedKey) throw new BadRequestException("No file uploaded");

    return this.getPublicUrl(folder, storedKey);
  }

  async uploadRemoteImage(
    url: string,
    key: string,
    folder: S3Folder,
    options?: IRemoteFetchOptions
  ) {
    const image = await downloadRemoteImage(url, options);
    const storedKey = await this.uploadFile(
      image as Express.Multer.File,
      key,
      folder
    );

    if (!storedKey) throw new BadRequestException("No image uploaded");

    return this.getPublicUrl(folder, storedKey);
  }

  async *iterateObjects(
    folder: S3Folder,
    prefix = ""
  ): AsyncGenerator<IStoredObject[]> {
    const folderPrefix = `${folder}/`;

    if (isS3ShardedLayout()) {
      const slash = prefix.indexOf("/");
      const shard = slash > 0 ? getS3Shard(prefix) : undefined;
      const listPrefix = shard ? `${folder}/${shard}/` : folderPrefix;
      let continuationToken: string | undefined;

      do {
        const response = await this.s3Client.send(
          new ListObjectsV2Command({
            Bucket: this.bucket,
            Prefix: listPrefix,
            ContinuationToken: continuationToken,
          })
        );

        const page: IStoredObject[] = [];

        for (const item of response.Contents ?? []) {
          if (!item.Key?.startsWith(folderPrefix)) continue;

          const ref = fromShardedObjectKey(item.Key);

          if (!ref || ref.folder !== folder) continue;
          if (prefix && !ref.key.startsWith(prefix)) continue;

          page.push({
            key: ref.key,
            etag: item.ETag?.replace(/"/g, ""),
            size: item.Size,
            lastModified: item.LastModified,
          });
        }

        if (page.length) yield page;

        continuationToken = response.IsTruncated
          ? response.NextContinuationToken
          : undefined;
      } while (continuationToken);

      return;
    }

    let continuationToken: string | undefined;

    do {
      const response = await this.s3Client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: `${folder}/${prefix}`,
          ContinuationToken: continuationToken,
        })
      );

      const page: IStoredObject[] = [];

      for (const item of response.Contents ?? []) {
        if (!item.Key?.startsWith(folderPrefix)) continue;

        page.push({
          key: item.Key.slice(folderPrefix.length),
          etag: item.ETag?.replace(/"/g, ""),
          size: item.Size,
          lastModified: item.LastModified,
        });
      }

      if (page.length) yield page;

      continuationToken = response.IsTruncated
        ? response.NextContinuationToken
        : undefined;
    } while (continuationToken);
  }

  private async listObjects(
    folder: S3Folder,
    prefix = ""
  ): Promise<IStoredObject[]> {
    const items: IStoredObject[] = [];

    for await (const page of this.iterateObjects(folder, prefix)) {
      items.push(...page);
    }

    return items;
  }

  async getAllKeys(folder: S3Folder, options?: { prefix?: string }) {
    try {
      const items = await this.listObjects(folder, options?.prefix);

      return items.map((item) => item.key);
    } catch (err) {
      this.logger.error(err, `Failed to get all keys: ${folder}`);
      throw err;
    }
  }

  async clearFolder(folder: S3Folder) {
    try {
      const keys = await this.getAllKeys(folder);

      await this.deleteFiles(keys, folder);

      return keys;
    } catch (err) {
      this.logger.error(err, `Failed to clear folder: ${folder}`);
      throw err;
    }
  }

  async getFile(
    folder: S3Folder,
    key: string,
    contentTo?: IGetFileRequest["contentTo"]
  ): Promise<IGetFileResponse> {
    try {
      const item = await this.s3Client
        .send(
          new GetObjectCommand({
            Bucket: this.bucket,
            Key: getS3ObjectKey(folder, key),
          })
        )
        .catch((err) => {
          throw new NotFoundException(err.Code);
        });

      return {
        etag: item.ETag,
        checksum: item.ChecksumSHA256,
        metadata: item.Metadata,
        modifiedAt: item.LastModified.toISOString(),
        type: item.ContentType,
        content:
          contentTo === "byteArray"
            ? await item.Body.transformToByteArray()
            : contentTo === "stream"
              ? item.Body.transformToWebStream()
              : await item.Body.transformToString(),
      };
    } catch (err) {
      this.logger.error(err, `Failed to get file: ${folder}/${key}`);
      throw err;
    }
  }

  private deleteObject(key: string, folder: S3Folder) {
    return this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: getS3ObjectKey(folder, key),
      })
    );
  }

  async deleteFile(key: string, folder: S3Folder) {
    try {
      const result = await this.deleteObject(key, folder);

      await invalidateS3PublicCache(
        getS3PublicCacheDirs(folder, key),
        this.logger
      );

      return result;
    } catch (err) {
      this.logger.error(err, `Failed to delete file: ${folder}/${key}`);
      throw err;
    }
  }

  async deleteFiles(keys: string[], folder: S3Folder) {
    try {
      if (isS3ShardedLayout()) {
        const results = [];
        let index = 0;
        const workers = Array.from(
          { length: Math.min(SHARDED_DELETE_CONCURRENCY, keys.length) },
          async () => {
            while (index < keys.length) {
              const key = keys[index++];
              results.push(await this.deleteObject(key, folder));
            }
          }
        );
        await Promise.all(workers);

        await invalidateS3PublicCache(
          keys.flatMap((key) => getS3PublicCacheDirs(folder, key)),
          this.logger
        );

        return results;
      }

      const results = [];

      for (let i = 0; i < keys.length; i += DELETE_BATCH_SIZE) {
        const batch = keys.slice(i, i + DELETE_BATCH_SIZE);

        results.push(
          await this.s3Client.send(
            new DeleteObjectsCommand({
              Bucket: this.bucket,
              Delete: {
                Objects: batch.map((key) => ({
                  Key: getS3ObjectKey(folder, key),
                })),
              },
            })
          )
        );
      }

      await invalidateS3PublicCache(
        keys.flatMap((key) => getS3PublicCacheDirs(folder, key)),
        this.logger
      );

      return results;
    } catch (err) {
      this.logger.error(err, `Failed to delete files in ${folder}: ${keys}`);
      throw err;
    }
  }

  async removeDuplicates(folder: S3Folder) {
    try {
      const seen = new Set<string>();
      const duplicates: string[] = [];

      for (const { key, etag } of await this.listObjects(folder)) {
        if (!etag) continue;

        if (seen.has(etag)) {
          duplicates.push(key);
        } else {
          seen.add(etag);
        }
      }

      await this.deleteFiles(duplicates, folder);

      return duplicates;
    } catch (err) {
      this.logger.error(err, `Failed to remove duplicates: ${folder}`);
      throw err;
    }
  }
}
