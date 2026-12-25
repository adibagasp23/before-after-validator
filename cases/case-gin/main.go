package main
func main(){ r:=gin.Default(); r.POST("/api/harga", func(c *gin.Context){ total:=c.GetInt("total"); persen:=c.GetInt("persen"); opsi:=c.GetBool("opsi"); d:=total*persen/100; if opsi { d+=5000 }; dbInsert("log_harga", total, d); c.JSON(200, gin.H{"total": total-d}) }) }
